import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Finding } from '@tabquest/core';
import { FINDING_LABEL, findingHeading, findingLabel, findingStep } from './findings';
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

  it('falls back to step 1 for a start-state finding no step visits', () => {
    const trace = syntheticTrace([{ name: 'A' }, { name: 'B' }], [1, 1]);
    expect(findingStep(trace, finding({ kind: 'blocked', nodes: ['synthetic#0'] }))).toBe(1);
  });

  it('Property 4 (pure half): the target is in range and is the first visiting step, or 1', () => {
    fc.assert(
      fc.property(traceArb(), (trace) => {
        for (const entry of trace.findings) {
          const step = findingStep(trace, entry);
          expect(step).toBeGreaterThanOrEqual(1);
          expect(step).toBeLessThanOrEqual(Math.max(trace.steps.length, 1));
          const visits = (index: number) => entry.nodes.includes(trace.steps[index]?.node ?? '');
          const first = trace.steps.findIndex((_, index) => visits(index));
          if (first === -1) {
            expect(step).toBe(1);
          } else {
            expect(visits(step - 1)).toBe(true);
            for (let earlier = 0; earlier < step - 1; earlier += 1) expect(visits(earlier)).toBe(false);
          }
        }
      }),
      RUNS,
    );
  });
});
