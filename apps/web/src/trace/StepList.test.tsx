// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { StepList } from './StepList';
import { syntheticTrace } from './syntheticTrace';

afterEach(cleanup);

function items(): HTMLElement[] {
  return screen.getAllByRole('listitem');
}

describe('StepList', () => {
  it('marks a step with no visible focus indicator and leaves visible ones unmarked', () => {
    const trace = syntheticTrace([
      { name: 'Checkout', role: 'button', visibleFocus: true },
      { name: 'Remove Ghost Lantern', role: 'button', visibleFocus: false },
    ]);

    render(<StepList trace={trace} currentStep={1} />);

    expect(items().map((item) => item.textContent)).toEqual([
      "Step 1: Tab → focus on 'Checkout' button",
      "Step 2: Tab → focus on 'Remove Ghost Lantern' button — no visible focus indicator",
    ]);
    expect(screen.getAllByTestId('ghost-icon')).toHaveLength(1);
    expect(items()[1]?.querySelector('[data-testid="ghost-icon"]')).not.toBeNull();
    expect(items()[0]?.querySelector('[data-testid="ghost-icon"]')).toBeNull();
  });

  it('renders the ghost as decoration, so it adds no words of its own', () => {
    const trace = syntheticTrace([{ name: 'Remove Ghost Lantern', role: 'button', visibleFocus: false }]);

    render(<StepList trace={trace} currentStep={1} />);

    const ghost = screen.getByTestId('ghost-icon');
    expect(ghost.getAttribute('aria-hidden')).toBe('true');
    expect(ghost.textContent).toBe('');
    expect(items()[0]?.textContent).toBe(
      "Step 1: Tab → focus on 'Remove Ghost Lantern' button — no visible focus indicator",
    );
  });
});
