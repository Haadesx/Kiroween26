// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { Trace } from '@tabquest/core';
import { Findings } from './Findings';
import { StepList } from '../trace/StepList';
import { syntheticTrace } from '../trace/syntheticTrace';
import cursedJson from '../../../../traces/golden/cursed-checkout.trace.json';
import hauntedJson from '../../../../traces/golden/haunted-settings.trace.json';

const cursed = cursedJson as unknown as Trace;
const haunted = hauntedJson as unknown as Trace;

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
    expect(summary.textContent).toContain('1 step where the keyboard jumped backwards');
    expect(summary.textContent).toContain('hint');
    expect(screen.getByRole('heading', { name: 'Keyboard order hints' })).toBeTruthy();
  });

  it('uses the plural for several steps', () => {
    render(<Findings trace={syntheticTrace(nodes, [0, 1, 0, 1, 0])} onJumpToStep={vi.fn()} />);

    expect(screen.getByTestId('backwards-focus-summary').textContent).toContain(
      '2 steps where the keyboard jumped backwards',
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
      '2 controls show no outline when the keyboard is on them.',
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
      '1 control shows no outline when the keyboard is on it.',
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

describe('blocked goal jump link (G-74 f)', () => {
  it('points the Cursed Checkout blocked goal at step 3, where the journey last progressed', () => {
    render(
      <>
        <StepList trace={cursed} currentStep={1} />
        <Findings trace={cursed} onJumpToStep={vi.fn()} />
      </>,
    );
    const blocked = screen.getByRole('heading', { level: 3, name: 'Goal not reached' }).closest('li');
    expect(blocked).not.toBeNull();
    if (blocked === null) return;

    const link = within(blocked).getByRole('link');
    expect(link.textContent).toBe('Jump to step 3');
    expect(link.getAttribute('href')).toBe('#step-3');
    expect(document.querySelector('#step-3')).not.toBeNull();
    expect(blocked.textContent).toContain('the last new place the keyboard reached');
  });

  it('renders no jump link for the Haunted Settings loop that no step enters', () => {
    render(<Findings trace={haunted} onJumpToStep={vi.fn()} />);
    const loop = screen.getByRole('heading', { level: 3, name: /^Loop with a way out/ }).closest('li');
    expect(loop).not.toBeNull();
    if (loop === null) return;
    expect(within(loop).queryAllByRole('link')).toHaveLength(0);
  });
});
