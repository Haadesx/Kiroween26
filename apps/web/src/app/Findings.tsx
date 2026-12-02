import type { Trace } from '@tabquest/core';
import { findingHeading, findingStep } from '../trace/findings';
import { invisibleFocusNodes } from '../trace/invisibleFocus';

interface FindingsProps {
  trace: Trace | null;
  onJumpToStep: (step: number) => void;
}

/**
 * Findings are prose first: an <h3> per finding, the explanation from the trace, then a
 * "Jump to step" link. The link targets the step's own id so it also scrolls there; the click
 * cues the replay, which sets aria-current="step" on that list item.
 *
 * The focus-visibility summary above the list is a stat rather than a FindingKind, so the frozen
 * trace contract stays unchanged (G-35): it names the count, the criterion, and the first step
 * where a control was reached without a visible indicator.
 */
export function Findings({ trace, onJumpToStep }: FindingsProps) {
  const findings = trace?.findings ?? [];
  const invisible = trace === null ? [] : invisibleFocusNodes(trace);
  const firstInvisibleStep = invisible.find((entry) => entry.firstStep !== null)?.firstStep ?? null;

  return (
    <section className="findings" aria-labelledby="findings-heading" data-testid="findings">
      <h2 id="findings-heading">Findings</h2>
      {invisible.length > 0 ? (
        <p className="focus-gap" data-testid="invisible-focus-summary">
          {invisible.length === 1
            ? '1 control shows no visible focus indicator (WCAG 2.4.7).'
            : `${invisible.length} controls show no visible focus indicator (WCAG 2.4.7).`}
          {firstInvisibleStep !== null ? (
            <>
              {' '}
              <a
                className="jump-link"
                href={`#step-${firstInvisibleStep}`}
                onClick={() => onJumpToStep(firstInvisibleStep)}
              >
                Jump to first
              </a>
            </>
          ) : null}
        </p>
      ) : null}
      {findings.length === 0 ? (
        <p className="hint">No findings recorded for this task.</p>
      ) : (
        <ul className="finding-list">
          {findings.map((finding, index) => {
            const step = trace ? findingStep(trace, finding) : 1;
            return (
              <li key={`${finding.kind}-${index}`} className={`finding finding--${finding.kind}`}>
                <h3>{findingHeading(finding)}</h3>
                <p>{finding.explanation}</p>
                <a className="jump-link" href={`#step-${step}`} onClick={() => onJumpToStep(step)}>
                  Jump to step {step}
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
