// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { App } from './App';

function stubReducedMotion(reduce: boolean) {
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

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.theme;
});

describe('autoplay of the cursed recording', () => {
  it('starts playing on load so the first ten seconds show the trap', () => {
    stubReducedMotion(false);

    render(<App />);

    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
  });

  it('stays still for a visitor who asked for reduced motion', () => {
    stubReducedMotion(true);

    render(<App />);

    expect(screen.getByRole('button', { name: 'Summon' })).toBeTruthy();
    expect(screen.getByRole('listitem', { current: 'step' })).toBeTruthy();
  });
});
