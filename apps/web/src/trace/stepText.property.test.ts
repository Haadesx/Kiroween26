import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { findingLabel, plainExplanation } from './findings';
import { describeStep, stepAnnouncement } from './stepText';
import { syntheticTrace } from './syntheticTrace';
import { MISSING_NODE, RUNS, traceArb } from './traceArbitrary';

// Feature: web-test-hardening, Requirement 1

describe('describeStep with a node the trace never recorded (haunted-ui Req 4.3)', () => {
  it('prints the node id and an unknown role instead of an empty name or undefined', () => {
    const trace = syntheticTrace([{ name: 'Checkout' }]);
    trace.steps[0]!.node = MISSING_NODE;

    const description = describeStep(trace, trace.steps[0]!);

    expect(description.name).toBe(MISSING_NODE);
    expect(description.role).toBe('unknown');
    expect(description.text).toBe(`Step 1: Tab → focus on '${MISSING_NODE}' unknown`);
  });
});

describe('step sentence properties', () => {
  it('Property 1: every step sentence starts with its number and key and never prints undefined', () => {
    fc.assert(
      fc.property(traceArb(), (trace) => {
        trace.steps.forEach((step, index) => {
          const description = describeStep(trace, step, [], trace.steps[index - 1]);
          expect(description.text.startsWith(`Step ${step.i}: ${step.key} `)).toBe(true);
          expect(description.text).not.toContain('undefined');
          expect(description.i).toBe(step.i);
          if (trace.nodes[step.node] === undefined) {
            expect(description.name).toBe(step.node);
            expect(description.role).toBe('unknown');
          }
        });
      }),
      RUNS,
    );
  });

  it('Property 2: an announcement frames the step and names exactly the findings this step enters', () => {
    fc.assert(
      fc.property(
        traceArb({ stepCount: { min: 0, max: 10 } }).chain((trace) =>
          fc.record({ trace: fc.constant(trace), cursor: fc.integer({ min: -1, max: trace.steps.length + 2 }) }),
        ),
        ({ trace, cursor }) => {
          const text = stepAnnouncement(trace, cursor);
          const step = trace.steps[cursor - 1];
          if (cursor < 1 || step === undefined) {
            expect(text).toBe('');
            return;
          }
          expect(text.startsWith(`Step ${step.i} of ${trace.steps.length}: ${step.key}.`)).toBe(true);

          const previous = trace.steps[cursor - 2];
          for (const finding of trace.findings) {
            const enters =
              finding.nodes.includes(step.node) && !(previous !== undefined && finding.nodes.includes(previous.node));
            const clause = `Finding (${findingLabel(finding.kind)}): ${plainExplanation(trace, finding)}`;
            expect(text.includes(clause), `${clause} on step ${cursor}`).toBe(enters);
          }
        },
      ),
      RUNS,
    );
  });
});
