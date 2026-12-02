import { useMemo } from 'react';
import type { Trace } from '@tabquest/core';
import { backwardsFocusSteps } from './backwardsFocus';
import styles from './StepList.module.css';
import { describeStep } from './stepText';

/**
 * Text equivalent of the maze: one list item per keystroke. `aria-current="step"` marks the
 * step the replay is standing on; the marker is a thicker bar and bold text in CSS, never
 * colour alone. `id="step-N"` gives the findings' "Jump to step N" links a real target, and
 * `id="trace-list"` is the target wp7-maze's SVG points `aria-describedby` at.
 *
 * A ghost glyph sits before steps whose control had no visible focus indicator. It is drawn by
 * CSS and marked aria-hidden on purpose: the sentence itself ends with "— no visible focus
 * indicator", so that clause is the icon's text alternative and a screen reader hears it once.
 */
export function StepList({ trace, currentStep }: { trace: Trace; currentStep: number }) {
  const backwards = useMemo(() => backwardsFocusSteps(trace), [trace]);
  return (
    <ol className="trace-list" id="trace-list" aria-labelledby="trace-heading" data-testid="trace-steps">
      {trace.steps.map((step, index) => {
        const description = describeStep(trace, step, backwards, trace.steps[index - 1]);
        return (
          <li key={step.i} id={`step-${step.i}`} aria-current={index + 1 === currentStep ? 'step' : undefined}>
            {description.invisibleFocus ? (
              <span className={styles.ghost} aria-hidden="true" data-testid="ghost-icon" />
            ) : null}
            {description.text}
          </li>
        );
      })}
    </ol>
  );
}
