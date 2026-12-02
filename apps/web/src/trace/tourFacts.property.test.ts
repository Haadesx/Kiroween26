import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Trace } from '@tabquest/core';
import { tourFacts } from './tourFacts';
import { RUNS, traceArb } from './traceArbitrary';

// Feature: web-test-hardening, Requirement 5

/** The tour's own notion of "inside the trap", restated so the property does not call the code under test. */
function inside(trace: Trace, step: Trace['steps'][number]): boolean {
  const trap = trace.findings.find((finding) => finding.kind === 'trap');
  if (trap === undefined) return false;
  const focus = trace.nodes[step.node]?.focus;
  if (focus !== undefined && trap.container !== null) return focus.inDialog === trap.container;
  return trap.nodes.includes(step.node);
}

describe('tourFacts properties', () => {
  it('Property 6: null iff no trap; entry is the first inside step; the quoted Escape never precedes it', () => {
    fc.assert(
      fc.property(traceArb(), (trace) => {
        const facts = tourFacts(trace);
        const trap = trace.findings.find((finding) => finding.kind === 'trap');
        if (trap === undefined) {
          expect(facts).toBeNull();
          return;
        }
        expect(facts).not.toBeNull();
        if (facts === null) return;

        expect(facts.trapContainer).toBe(trap.container ?? 'the dialog');

        const firstInside = trace.steps.findIndex((step) => inside(trace, step));
        expect(facts.enterStep).toBe(firstInside === -1 ? null : firstInside + 1);

        if (facts.escapeStep !== null) {
          const escape = trace.steps[facts.escapeStep - 1]!;
          expect(escape.key).toBe('Escape');
          expect(inside(trace, escape)).toBe(true);
          expect(facts.enterStep).not.toBeNull();
          expect(facts.enterStep!).toBeLessThanOrEqual(facts.escapeStep);
        } else {
          expect(trace.steps.some((step) => step.key === 'Escape' && inside(trace, step))).toBe(false);
          expect(facts.escapeName).toBeNull();
        }
      }),
      RUNS,
    );
  });
});
