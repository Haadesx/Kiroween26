import { useMemo } from 'react';
import type { Trace } from '@tabquest/core';
import { backwardsFocusSteps } from './backwardsFocus';
import styles from './StepList.module.css';
import { describeStep } from './stepText';

/**
 * Text equivalent of the maze: one list item per keystroke. `aria-current="step"` marks the
 * step the replay is standing on; the marker is an amber wash, bold text and an ink bar in CSS, never
 * colour alone. `id="step-N"` gives the findings' "Jump to step N" links a real target, and
 * `id="trace-list"` is the target wp7-maze's SVG points `aria-describedby` at.
 *
 * A ghost mark sits in the margin of steps whose control had no visible focus indicator. It is drawn by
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
            <LogLine text={description.text} />
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Sets "Step N: KEY → target" as log columns: the step number, the key as a keycap, then the rest.
 * Only spans are added, so the item's text is exactly the sentence describeStep wrote; a sentence of
 * any other shape is printed as it is.
 */
function LogLine({ text }: { text: string }) {
  const match = /^(Step \d+:) (\S+) → ([\s\S]*)$/.exec(text);
  if (match === null) return <>{text}</>;
  return (
    <>
      <span className="step-no">{match[1]}</span>{' '}
      <span>
        <kbd>{match[2]}</kbd> → {match[3]}
      </span>
    </>
  );
}
