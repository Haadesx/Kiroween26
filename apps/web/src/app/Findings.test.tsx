// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Findings } from './Findings';
import { syntheticTrace } from '../trace/syntheticTrace';

afterEach(cleanup);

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
