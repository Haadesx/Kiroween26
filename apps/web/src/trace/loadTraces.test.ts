import { describe, expect, it } from 'vitest';
import { TASKS, getFixedTask, getTask, getTrace, isTaskId } from './loadTraces';

// Feature: web-test-hardening, Requirement 14.1, 14.2

describe('task data', () => {
  it('accepts exactly the bundled task ids', () => {
    expect(TASKS.map((task) => task.id)).toEqual([
      'cursed-checkout',
      'cursed-checkout-fixed',
      'haunted-settings',
      'monaco-tab-trapping',
      'monaco-tab-trapping-fixed',
      'codemirror5-tab-trapping',
      'codemirror5-tab-trapping-fixed',
      'ace-tab-trapping',
      'ace-tab-trapping-fixed',
      'tingle-modal-focus-lost',
      'tingle-modal-focus-lost-fixed',
    ]);
    for (const task of TASKS) expect(isTaskId(task.id)).toBe(true);
    for (const value of ['', 'cursed', 'Cursed-Checkout', 'haunted-settings-fixed', 'cursed-checkout ']) {
      expect(isTaskId(value)).toBe(false);
    }
  });

  it('throws a readable error for an unknown task id', () => {
    expect(() => getTask('nope' as never)).toThrow('Unknown task id: nope');
  });

  it('offers a fixed twin for the cursed checkout and each real library, never for a fixed task', () => {
    expect(getFixedTask('cursed-checkout')?.id).toBe('cursed-checkout-fixed');
    expect(getFixedTask('monaco-tab-trapping')?.id).toBe('monaco-tab-trapping-fixed');
    expect(getFixedTask('codemirror5-tab-trapping')?.id).toBe('codemirror5-tab-trapping-fixed');
    expect(getFixedTask('monaco-tab-trapping-fixed')).toBeNull();
    expect(getFixedTask('cursed-checkout-fixed')).toBeNull();
    expect(getFixedTask('haunted-settings')).toBeNull();
  });

  it('prefers the golden CI recording over the hand-written sample', () => {
    // traces/golden has our three tasks and traces/sample has a cursed-checkout sample. A real
    // library's task reads examples/real-world/<case>/before (the task) and after (its -fixed twin).
    for (const task of TASKS) {
      const entry = getTrace(task.id);
      // Real-library recordings were made locally, not by the CI recorder, and say so.
      expect(entry?.source).toBe(task.realWorld ? 'real-world' : 'golden');
      const recorded = task.realWorld
        ? task.id.endsWith('-fixed')
          ? task.id.replace(/-fixed$/, '-after')
          : `${task.id}-before`
        : task.id;
      expect(entry?.trace.task.id).toBe(recorded);
    }
  });

  it('points every fixture path below the fixtures roster, never at another origin', () => {
    for (const task of TASKS) {
      expect(task.fixturePath).toMatch(
        task.realWorld ? /^real-world\/[a-z0-9-]+\/(before|after)\.html$/ : /^[a-z-]+\/(\?fixed=1)?$/,
      );
    }
  });
});
