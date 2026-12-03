import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Finding, Trace } from '@tabquest/core';
import { FINDING_LABEL, findingHeading, findingLabel, findingStep, lastProgressStep } from './findings';
import cursedJson from '../../../../traces/golden/cursed-checkout.trace.json';
import hauntedJson from '../../../../traces/golden/haunted-settings.trace.json';
import { syntheticTrace } from './syntheticTrace';
import { RUNS, traceArb } from './traceArbitrary';

// Feature: web-test-hardening, Requirement 3

const finding = (overrides: Partial<Finding>): Finding => ({
  kind: 'trap',
  nodes: [],
  container: null,
  replay: [],
  explanation: 'x',
  ...overrides,
});

describe('findingHeading and findingLabel', () => {
  it('names the kind in words, and the container when the finding has one', () => {
    expect(findingHeading(finding({ kind: 'trap', container: 'Join the Coven' }))).toBe(
      "Keyboard trap in 'Join the Coven'",
    );
    expect(findingHeading(finding({ kind: 'blocked', container: null }))).toBe('Blocked goal');
    expect(findingHeading(finding({ kind: 'intentional-loop', container: 'Choose your familiar' }))).toBe(
      "Intentional loop in 'Choose your familiar'",
    );
  });

  it('gives every kind a distinct, non-empty label', () => {
    const labels = Object.keys(FINDING_LABEL).map((kind) => findingLabel(kind as Finding['kind']));
    expect(new Set(labels).size).toBe(labels.length);
    for (const label of labels) expect(label.trim()).not.toBe('');
  });
});

describe('findingStep', () => {
  it('lands on the first step that visits one of the nodes', () => {
    const trace = syntheticTrace([{ name: 'A' }, { name: 'B' }, { name: 'C' }], [0, 2, 1, 2]);
    expect(findingStep(trace, finding({ nodes: ['synthetic#1', 'synthetic#2'] }))).toBe(2);
  });

  it('sends a blocked start-state finding to the last step that reached a new focus position', () => {
    // A, B, C, then B and C again: step 3 is the last press that got anywhere new.
    const trace = syntheticTrace([{ name: 'S' }, { name: 'A' }, { name: 'B' }, { name: 'C' }], [1, 2, 3, 2, 3]);
    expect(lastProgressStep(trace)).toBe(3);
    expect(findingStep(trace, finding({ kind: 'blocked', nodes: ['synthetic#0'] }))).toBe(3);
  });

  it('gives no step to a blocked finding when the trace has no steps', () => {
    const trace = syntheticTrace([{ name: 'A' }], []);
    expect(findingStep(trace, finding({ kind: 'blocked', nodes: ['synthetic#0'] }))).toBeNull();
  });

  it('gives no step to any other finding no step visits, instead of an unrelated step 1', () => {
    const trace = syntheticTrace([{ name: 'A' }, { name: 'B' }, { name: 'C' }], [0, 1]);
    expect(findingStep(trace, finding({ kind: 'intentional-loop', nodes: ['synthetic#2'] }))).toBeNull();
  });

  it('on the Cursed Checkout golden trace, the blocked goal lands on step 3, not step 1 (G-74)', () => {
    const trace = cursedJson as unknown as Trace;
    const blocked = trace.findings.find((entry) => entry.kind === 'blocked');
    expect(blocked).toBeDefined();
    if (blocked === undefined) return;
    // Steps: Shift+Tab → Checkout, Enter → Email (dialog), Tab → Join, Tab → Email, Escape → Email.
    // Step 3 is the last press that reached a new focus position; after it the trap only cycles.
    expect(findingStep(trace, blocked)).toBe(3);
  });

  it('on the Haunted Settings golden trace, the warded dialog no step enters gets no jump link', () => {
    const trace = hauntedJson as unknown as Trace;
    const loop = trace.findings.find((entry) => entry.kind === 'intentional-loop');
    expect(loop).toBeDefined();
    if (loop === undefined) return;
    expect(findingStep(trace, loop)).toBeNull();
  });

  it('Property 4 (pure half): the target is in range and is the first visiting step, or the fallback', () => {
    fc.assert(
      fc.property(traceArb(), (trace) => {
        for (const entry of trace.findings) {
          const step = findingStep(trace, entry);
          const visits = (index: number) => entry.nodes.includes(trace.steps[index]?.node ?? '');
          const first = trace.steps.findIndex((_, index) => visits(index));
          if (first === -1) {
            expect(step).toBe(entry.kind === 'blocked' ? lastProgressStep(trace) : null);
          } else {
            expect(step).not.toBeNull();
            if (step === null) return;
            expect(step).toBeGreaterThanOrEqual(1);
            expect(step).toBeLessThanOrEqual(trace.steps.length);
            expect(visits(step - 1)).toBe(true);
            for (let earlier = 0; earlier < step - 1; earlier += 1) expect(visits(earlier)).toBe(false);
          }
        }
      }),
      RUNS,
    );
  });
});
