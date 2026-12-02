// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from './App';

// Feature: web-test-hardening, Requirement 8.3 (haunted-ui Property 6)

function preferReducedMotion(reduce: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: reduce && query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}

interface TextView {
  steps: string[];
  current: string | null;
  findings: string;
  live: string;
}

/** Everything a non-visual reader gets, after `presses` Step forwards. */
function textView(reduce: boolean, presses: number): TextView {
  preferReducedMotion(reduce);
  const { unmount } = render(<App />);
  const forward = screen.getByRole('button', { name: 'Step forward' });
  for (let press = 0; press < presses; press += 1) fireEvent.click(forward);
  const list = document.getElementById('trace-list');
  const view = {
    steps: Array.from(list?.querySelectorAll('li') ?? [], (item) => item.textContent ?? ''),
    current: document.querySelector('[aria-current="step"]')?.textContent ?? null,
    findings: screen.getByTestId('findings').textContent ?? '',
    live: screen.getByTestId('live-region').textContent ?? '',
  };
  unmount();
  return view;
}

beforeEach(() => {
  // The autoplay clock must not tick between the two renders being compared.
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  delete document.documentElement.dataset.theme;
});

describe('reduced motion changes the drawing, not the data', () => {
  it.each([0, 1, 3])('renders the same list, current step, findings and announcement after %i presses', (presses) => {
    const still = textView(true, presses);
    const moving = textView(false, presses);

    expect(still.steps.length).toBeGreaterThan(0);
    expect(still.current).toMatch(new RegExp(`^Step ${presses + 1}:`));
    expect(moving).toEqual(still);
  });

  it('marks the maze, and only the maze, as still', () => {
    preferReducedMotion(true);
    render(<App />);
    expect(screen.getByTestId('maze').getAttribute('data-reduced-motion')).toBe('true');
    expect(screen.getByTestId('wisp').getAttribute('data-animated')).toBe('false');
    cleanup();

    preferReducedMotion(false);
    render(<App />);
    expect(screen.getByTestId('maze').getAttribute('data-reduced-motion')).toBe('false');
    expect(screen.getByTestId('wisp').getAttribute('data-animated')).toBe('true');
  });
});
