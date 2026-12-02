import { describe, expect, it } from 'vitest';
import { TASKS, getFixedTask, getTask, getTrace, isTaskId } from './loadTraces';

// Feature: web-test-hardening, Requirement 14.1, 14.2

describe('task data', () => {
  it('accepts exactly the three task ids', () => {
    expect(TASKS.map((task) => task.id)).toEqual(['cursed-checkout', 'cursed-checkout-fixed', 'haunted-settings']);
    for (const task of TASKS) expect(isTaskId(task.id)).toBe(true);
    for (const value of ['', 'cursed', 'Cursed-Checkout', 'haunted-settings-fixed', 'cursed-checkout ']) {
      expect(isTaskId(value)).toBe(false);
    }
  });

  it('throws a readable error for an unknown task id', () => {
    expect(() => getTask('nope' as never)).toThrow('Unknown task id: nope');
  });

  it('offers a fixed twin only for the cursed checkout', () => {
    expect(getFixedTask('cursed-checkout')?.id).toBe('cursed-checkout-fixed');
    expect(getFixedTask('cursed-checkout-fixed')).toBeNull();
    expect(getFixedTask('haunted-settings')).toBeNull();
  });

  it('prefers the golden CI recording over the hand-written sample', () => {
    // traces/golden has all three tasks and traces/sample has a cursed-checkout sample.
    for (const task of TASKS) {
      const entry = getTrace(task.id);
      expect(entry?.source).toBe('golden');
      expect(entry?.trace.task.id).toBe(task.id);
    }
  });

  it('points every fixture path below the fixtures roster, never at another origin', () => {
    for (const task of TASKS) expect(task.fixturePath).toMatch(/^[a-z-]+\/(\?fixed=1)?$/);
  });
});
