import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Finding, Trace } from '@tabquest/core';
import {
  FINDING_LABEL,
  findingHeading,
  findingLabel,
  findingStep,
  lastProgressStep,
  plainExplanation,
} from './findings';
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
    expect(findingHeading(finding({ kind: 'blocked', container: null }))).toBe('Goal not reached');
    expect(findingHeading(finding({ kind: 'intentional-loop', container: 'Choose your familiar' }))).toBe(
      "Loop with a way out in 'Choose your familiar'",
    );
  });

  it('gives every kind a distinct, non-empty label', () => {
    const labels = Object.keys(FINDING_LABEL).map((kind) => findingLabel(kind as Finding['kind']));
    expect(new Set(labels).size).toBe(labels.length);
    for (const label of labels) expect(label.trim()).not.toBe('');
  });
});

describe('plainExplanation', () => {
  const cursed = cursedJson as unknown as Trace;
  const nodeNamed = (trace: Trace, name: string) =>
    Object.keys(trace.nodes).find((id) => trace.nodes[id]?.focus.name === name)!;

  it('says a one-control trap is stuck, and claims only that no key gets it out', () => {
    const email = nodeNamed(cursed, 'Email');
    expect(plainExplanation(cursed, finding({ nodes: [email] }))).toBe(
      'The keyboard is stuck on “Email”: no key gets it out.',
    );
    expect(plainExplanation(cursed, finding({ nodes: [email], container: 'Join the Coven' }))).toBe(
      'In the “Join the Coven” popup the keyboard is stuck on “Email”: no key gets it out.',
    );
  });

  it('names an unnamed control by its role', () => {
    const copy = structuredClone(cursed);
    const email = nodeNamed(copy, 'Email');
    copy.nodes[email]!.focus.name = '';
    copy.nodes[email]!.focus.role = 'textbox';
    expect(plainExplanation(copy, finding({ nodes: [email] }))).toBe(
      'The keyboard is stuck on an unnamed text box: no key gets it out.',
    );
  });

  it('lists several controls as one loop', () => {
    const nodes = [nodeNamed(cursed, 'Email'), nodeNamed(cursed, 'Join')];
    expect(plainExplanation(cursed, finding({ nodes }))).toBe(
      'The keyboard goes round “Email” and “Join”, and no key gets it out.',
    );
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

  it('does not send a blocked goal to a step that only returned to the start (hades-codex #191 finding 1)', () => {
    // Start on body, then A, body, B, A. Step 2 visits the blocked finding's start node, but a
    // return to the start is not progress: the link must land on step 3 (B), not step 2.
    const trace = syntheticTrace(
      [{ name: 'Page', isBody: true, role: null, tag: 'body' }, { name: 'A' }, { name: 'B' }],
      [1, 0, 2, 1],
    );
    trace.edges = [{ from: 'synthetic#0', key: 'Tab', to: 'synthetic#1' }];
    const blocked = finding({ kind: 'blocked', nodes: ['synthetic#0'] });
    expect(lastProgressStep(trace)).toBe(3);
    expect(findingStep(trace, blocked)).toBe(3);
  });

  it('does not count a return to the blocked start as progress when no edge names the start', () => {
    // Same journey with no recorded edges: the finding itself names the start node.
    const trace = syntheticTrace(
      [{ name: 'Page', isBody: true, role: null, tag: 'body' }, { name: 'A' }, { name: 'B' }],
      [1, 0, 1],
    );
    expect(findingStep(trace, finding({ kind: 'blocked', nodes: ['synthetic#0'] }))).toBe(1);
  });

  it('uses the blocked start, not an earlier matching edge, to find the last progress step (hades-codex #191 review 2, finding 1)', () => {
    // S → A → B → A. The valid Tab edge B → A is listed before S → A, so guessing the start from
    // the first edge into A would pre-mark B as seen and land on step 1 instead of step 2.
    const trace = syntheticTrace([{ name: 'S' }, { name: 'A' }, { name: 'B' }], [1, 2, 1]);
    trace.edges = [
      { from: 'synthetic#2', key: 'Tab', to: 'synthetic#1' },
      { from: 'synthetic#0', key: 'Tab', to: 'synthetic#1' },
    ];
    expect(findingStep(trace, finding({ kind: 'blocked', nodes: ['synthetic#0'] }))).toBe(2);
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

  it('Property 4 (pure half): a blocked goal lands on a step that reached a never-held position, any other finding on its first visiting step', () => {
    fc.assert(
      fc.property(traceArb(), (trace) => {
        for (const entry of trace.findings) {
          const step = findingStep(trace, entry);
          if (entry.kind === 'blocked') {
            // Brute-force reference: the last step whose node is not a position held before step 1
            // (the finding's start node, or, only when it names none, the source of step 1's edge)
            // nor any earlier step's node.
            const start = trace.edges.find(
              (edge) => edge.to === trace.steps[0]?.node && edge.key === trace.steps[0]?.key,
            )?.from;
            const before = entry.nodes.length > 0 || start === undefined ? entry.nodes : [start];
            let expected: number | null = null;
            trace.steps.forEach((current, index) => {
              if (before.includes(current.node)) return;
              if (trace.steps.slice(0, index).some((earlier) => earlier.node === current.node)) return;
              expected = index + 1;
            });
            expect(step).toBe(expected);
            if (step !== null) expect(entry.nodes).not.toContain(trace.steps[step - 1]?.node);
            continue;
          }
          const visits = (index: number) => entry.nodes.includes(trace.steps[index]?.node ?? '');
          const first = trace.steps.findIndex((_, index) => visits(index));
          if (first === -1) {
            expect(step).toBeNull();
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
