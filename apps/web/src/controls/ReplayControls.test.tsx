// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ReplayControls } from './ReplayControls';
import type { Replay } from './useReplay';
import { getTask } from '../trace/loadTraces';
import { syntheticTrace } from '../trace/syntheticTrace';

// Feature: web-test-hardening, Requirement 13.1

afterEach(cleanup);

function replay(overrides: Partial<Replay> = {}): Replay {
  return {
    cursor: 2,
    playing: false,
    speed: 1,
    toggle: vi.fn(),
    play: vi.fn(),
    next: vi.fn(),
    prev: vi.fn(),
    goToStep: vi.fn(),
    setSpeed: vi.fn(),
    ...overrides,
  };
}

function renderControls(props: Partial<Parameters<typeof ReplayControls>[0]> = {}) {
  const onShowFix = vi.fn();
  const view = render(
    <ReplayControls
      trace={syntheticTrace([{ name: 'A' }, { name: 'B' }, { name: 'C' }])}
      replay={replay()}
      fixedTask={getTask('cursed-checkout-fixed')}
      onShowFix={onShowFix}
      fixtureHref="/fixtures/cursed-checkout/"
      fixtureLabel="Cursed Checkout"
      {...props}
    />,
  );
  return { ...view, onShowFix };
}

const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;

describe('ReplayControls', () => {
  it('names the action it will take: Summon while paused, Pause while playing', () => {
    const { rerender } = renderControls();
    expect(button('Summon')).toBeTruthy();
    rerender(
      <ReplayControls
        trace={syntheticTrace([{ name: 'A' }])}
        replay={replay({ playing: true })}
        fixedTask={null}
        onShowFix={vi.fn()}
        fixtureHref="/fixtures/cursed-checkout/"
        fixtureLabel="Cursed Checkout"
      />,
    );
    expect(button('Pause')).toBeTruthy();
  });

  it('wires each control to its replay action and reports the position in text', () => {
    const actions = replay();
    const { onShowFix } = renderControls({ replay: actions });
    fireEvent.click(button('Summon'));
    fireEvent.click(button('Step back'));
    fireEvent.click(button('Step forward'));
    fireEvent.click(button('Show fix'));
    fireEvent.change(screen.getByRole('combobox', { name: 'Speed' }), { target: { value: '0.5' } });

    expect(actions.toggle).toHaveBeenCalledTimes(1);
    expect(actions.prev).toHaveBeenCalledTimes(1);
    expect(actions.next).toHaveBeenCalledTimes(1);
    expect(actions.setSpeed).toHaveBeenCalledWith(0.5);
    expect(onShowFix).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/^Step 2 of 3\./)).toBeTruthy();
  });

  it('disables only the replay actions when there is no trace, and says why', () => {
    renderControls({ trace: null });
    for (const name of ['Summon', 'Step back', 'Step forward']) expect(button(name).disabled).toBe(true);
    expect((screen.getByRole('combobox', { name: 'Speed' }) as HTMLSelectElement).disabled).toBe(true);
    expect(button('Show fix').disabled).toBe(false);
    expect(screen.getByText(/No trace is recorded for this task yet/)).toBeTruthy();
  });

  it('disables Show fix when the task has no fixed twin', () => {
    renderControls({ fixedTask: null });
    expect(button('Show fix').disabled).toBe(true);
  });

  it('opens the fixture in a new tab without leaking the opener or referrer, and says so', () => {
    renderControls();
    const link = screen.getByRole('link', { name: /Try it yourself/ });
    expect(link.getAttribute('href')).toBe('/fixtures/cursed-checkout/');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')?.split(' ')).toContain('noreferrer');
    expect(link.textContent).toContain('opens the Cursed Checkout fixture in a new tab');
  });
});
