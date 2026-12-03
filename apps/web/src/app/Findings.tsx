import type { Trace } from '@tabquest/core';
import { findingHeading, findingStep } from '../trace/findings';
import { backwardsFocusSteps } from '../trace/backwardsFocus';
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
  const backwards = trace === null ? [] : backwardsFocusSteps(trace);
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
            // Null when no step is a useful target (and always for a trace with no steps, whose
            // empty list has no #step-N anchor), so the finding renders without a link.
            const step = trace ? findingStep(trace, finding) : null;
            // A blocked goal's step is not one of its nodes, so say what the link points at.
            const lastProgress = step !== null && finding.kind === 'blocked';
            return (
              <li key={`${finding.kind}-${index}`} className={`finding finding--${finding.kind}`}>
                <h3>{findingHeading(finding)}</h3>
                <p>{finding.explanation}</p>
                {step === null ? null : (
                  <p className="finding-jump">
                    <a className="jump-link" href={`#step-${step}`} onClick={() => onJumpToStep(step)}>
                      Jump to step {step}
                    </a>
                    {lastProgress ? ', the last step that reached a new focus position.' : null}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {trace?.stats.truncated === true ? (
        <p className="hint" data-testid="truncated-note">
          This run hit its exploration bounds before it finished, so findings past those bounds are not covered.
        </p>
      ) : null}
      {backwards.length > 0 ? (
        <section className="backwards-hint" aria-labelledby="backwards-hint-heading" data-testid="backwards-focus-summary">
          <h3 id="backwards-hint-heading">Focus order hints</h3>
          <p>
            {backwards.length === 1
              ? '1 step where focus jumped backwards'
              : `${backwards.length} steps where focus jumped backwards`}{' '}
            (Tab moved earlier in reading order, or Shift+Tab moved later). This is a hint about focus order, not
            a finding.
          </p>
        </section>
      ) : null}
    </section>
  );
}
