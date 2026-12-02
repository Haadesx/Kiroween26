import type { Trace } from '@tabquest/core';
import { describeStep } from './stepText';

/**
 * Text equivalent of the maze: one list item per keystroke. `aria-current="step"` marks the
 * step the replay is standing on; the marker is a thicker bar and bold text in CSS, never
 * colour alone.
 */
export function StepList({ trace, currentStep }: { trace: Trace; currentStep: number }) {
  return (
    <ol className="trace-list" aria-labelledby="trace-heading">
      {trace.steps.map((step, index) => (
        <li key={step.i} aria-current={index + 1 === currentStep ? 'step' : undefined}>
          {describeStep(trace, step).text}
        </li>
      ))}
    </ol>
  );
}
