// @vitest-environment jsdom
import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { backwardsFocusSteps } from './backwardsFocus';
import { StepList } from './StepList';
import { describeStep } from './stepText';
import { RUNS, traceArb } from './traceArbitrary';

// Feature: web-test-hardening, Requirement 2

afterEach(cleanup);

describe('StepList properties', () => {
  it('Property 3: the list is the trace, with exactly one current step at the cursor', () => {
    fc.assert(
      fc.property(
        traceArb({ stepCount: { min: 1, max: 12 } }).chain((trace) =>
          fc.record({ trace: fc.constant(trace), cursor: fc.integer({ min: 1, max: trace.steps.length }) }),
        ),
        ({ trace, cursor }) => {
          const { container, unmount } = render(<StepList trace={trace} currentStep={cursor} />);
          try {
            const list = container.querySelector('ol#trace-list');
            expect(list?.getAttribute('aria-labelledby')).toBe('trace-heading');
            const items = Array.from(list?.querySelectorAll(':scope > li') ?? []);
            expect(items).toHaveLength(trace.steps.length);

            const backwards = backwardsFocusSteps(trace);
            items.forEach((item, index) => {
              const step = trace.steps[index]!;
              expect(item.id).toBe(`step-${step.i}`);
              expect(item.textContent).toBe(describeStep(trace, step, backwards, trace.steps[index - 1]).text);
              expect(item.textContent).not.toContain('undefined');
            });

            const current = container.querySelectorAll('[aria-current="step"]');
            expect(current).toHaveLength(1);
            expect(current[0]).toBe(items[cursor - 1]);
          } finally {
            unmount();
          }
        },
      ),
      RUNS,
    );
  });
});
