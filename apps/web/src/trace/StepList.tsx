import type { Trace } from '@tabquest/core';
import { describeStep } from './stepText';

/**
 * Text equivalent of the maze: one list item per keystroke. `aria-current="step"` marks the
 * step the replay is standing on; the marker is a thicker bar and bold text in CSS, never
 * colour alone. `id="step-N"` gives the findings' "Jump to step N" links a real target, and
 * `id="trace-list"` is the target wp7-maze's SVG points `aria-describedby` at.
 */
export function StepList({ trace, currentStep }: { trace: Trace; currentStep: number }) {
  return (
    <ol className="trace-list" id="trace-list" aria-labelledby="trace-heading" data-testid="trace-steps">
      {trace.steps.map((step, index) => (
        <li
          key={step.i}
          id={`step-${step.i}`}
          aria-current={index + 1 === currentStep ? 'step' : undefined}
        >
          {describeStep(trace, step).text}
        </li>
      ))}
    </ol>
  );
}
