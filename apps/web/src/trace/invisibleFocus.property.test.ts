import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { invisibleFocusNodes } from './invisibleFocus';
import { RUNS, traceArb } from './traceArbitrary';

// Feature: web-test-hardening, Requirement 4

describe('invisibleFocusNodes properties', () => {
  it('Property 5: controls partition exactly the invisible, non-body nodes, ordered by first step', () => {
    fc.assert(
      fc.property(traceArb(), (trace) => {
        const controls = invisibleFocusNodes(trace);

        const expected = Object.entries(trace.nodes)
          .filter(([, entry]) => !entry.focus.visibleFocus && !entry.focus.isBody)
          .map(([node]) => node)
          .sort();
        const reported = controls.flatMap((control) => control.nodes);
        // Same set, and no node counted under two controls.
        expect([...reported].sort()).toEqual(expected);
        expect(new Set(reported).size).toBe(reported.length);

        for (const control of controls) {
          const stepsOf = control.nodes
            .map((node) => trace.steps.findIndex((step) => step.node === node))
            .filter((index) => index !== -1);
          const earliest = stepsOf.length === 0 ? null : Math.min(...stepsOf) + 1;
          expect(control.firstStep).toBe(earliest);
        }

        const order = controls.map((control) => control.firstStep ?? Number.POSITIVE_INFINITY);
        for (let index = 1; index < order.length; index += 1) {
          expect(order[index]!).toBeGreaterThanOrEqual(order[index - 1]!);
        }
      }),
      RUNS,
    );
  });
});
