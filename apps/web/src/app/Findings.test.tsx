// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Findings } from './Findings';
import { syntheticTrace } from '../trace/syntheticTrace';

afterEach(cleanup);

describe('backwards-focus summary', () => {
  const rect = (x: number, y: number) => ({ x, y, w: 80, h: 30 });
  const nodes = [
    { name: 'A', rect: rect(10, 10) },
    { name: 'B', rect: rect(100, 10) },
    { name: 'C', rect: rect(10, 100) },
  ];

  it('shows the count and calls it a hint when a step jumped backwards', () => {
    render(<Findings trace={syntheticTrace(nodes, [0, 1, 0])} onJumpToStep={vi.fn()} />);

    const summary = screen.getByTestId('backwards-focus-summary');
    expect(summary.textContent).toContain('1 step where focus jumped backwards');
    expect(summary.textContent).toContain('hint');
    expect(screen.getByRole('heading', { name: 'Focus order hints' })).toBeTruthy();
  });

  it('uses the plural for several steps', () => {
    render(<Findings trace={syntheticTrace(nodes, [0, 1, 0, 1, 0])} onJumpToStep={vi.fn()} />);

    expect(screen.getByTestId('backwards-focus-summary').textContent).toContain(
      '2 steps where focus jumped backwards',
    );
  });

  it('is absent when no step jumped backwards', () => {
    render(<Findings trace={syntheticTrace(nodes)} onJumpToStep={vi.fn()} />);

    expect(screen.queryByTestId('backwards-focus-summary')).toBeNull();
  });
});

describe('focus-visibility summary', () => {
  it('counts the controls without a visible indicator and jumps to the first one', () => {
    const trace = syntheticTrace([
      { name: 'Checkout', role: 'button', visibleFocus: true },
      { name: 'Remove Ghost Lantern', role: 'button', visibleFocus: false },
      { name: 'Remove Spirit Board', role: 'button', visibleFocus: false },
    ]);
    const jump = vi.fn();

    render(<Findings trace={trace} onJumpToStep={jump} />);

    expect(screen.getByTestId('invisible-focus-summary').textContent).toContain(
      '2 controls show no visible focus indicator (WCAG 2.4.7).',
    );
    const link = screen.getByRole('link', { name: 'Jump to first' });
    expect(link.getAttribute('href')).toBe('#step-2');
    fireEvent.click(link);
    expect(jump).toHaveBeenCalledWith(2);
  });

  it('uses the singular for one control', () => {
    const trace = syntheticTrace([{ name: 'Remove Ghost Lantern', role: 'button', visibleFocus: false }]);

    render(<Findings trace={trace} onJumpToStep={vi.fn()} />);

    expect(screen.getByTestId('invisible-focus-summary').textContent).toContain(
      '1 control shows no visible focus indicator (WCAG 2.4.7).',
    );
  });

  it('stays out of the panel when every control shows focus', () => {
    const trace = syntheticTrace([
      { name: '', tag: 'body', role: null, isBody: true, visibleFocus: false },
      { name: 'Checkout', role: 'button', visibleFocus: true },
    ]);

    render(<Findings trace={trace} onJumpToStep={vi.fn()} />);

    expect(screen.queryByTestId('invisible-focus-summary')).toBeNull();
  });
});
