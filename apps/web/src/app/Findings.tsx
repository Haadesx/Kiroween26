import type { Trace } from '@tabquest/core';
import { findingHeading, findingStep, plainExplanation } from '../trace/findings';
import { backwardsFocusSteps } from '../trace/backwardsFocus';
import { invisibleFocusNodes } from '../trace/invisibleFocus';

interface FindingsProps {
  trace: Trace | null;
  onJumpToStep: (step: number) => void;
}

/**
 * Findings are prose first: an <h3> per finding, one plain sentence built from the trace's fields,
 * then a "Jump to step" link. The link targets the step's own id so it also scrolls there; the
 * click cues the replay, which sets aria-current="step" on that list item.
 *
 * The focus-visibility summary above the list is a stat rather than a FindingKind, so the frozen
 * trace contract stays unchanged (G-35): it names the count and the first step where a control was
 * reached without a visible outline.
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
            ? '1 control shows no outline when the keyboard is on it.'
            : `${invisible.length} controls show no outline when the keyboard is on them.`}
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
        invisible.length === 0 ? (
          <p className="hint">No problems recorded for this task.</p>
        ) : null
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
                <p>{trace === null ? finding.explanation : plainExplanation(trace, finding)}</p>
                {step === null ? null : (
                  <p className="finding-jump">
                    <a className="jump-link" href={`#step-${step}`} onClick={() => onJumpToStep(step)}>
                      Jump to step {step}
                    </a>
                    {lastProgress ? ', the last new place the keyboard reached.' : null}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {trace?.stats.truncated === true ? (
        <p className="hint" data-testid="truncated-note">
          The test hit its time or size limit before it finished, so it may not have found every problem.
        </p>
      ) : null}
      {backwards.length > 0 ? (
        <section
          className="backwards-hint"
          aria-labelledby="backwards-hint-heading"
          data-testid="backwards-focus-summary"
        >
          <h3 id="backwards-hint-heading">Keyboard order hints</h3>
          <p>
            {backwards.length === 1
              ? '1 step where the keyboard jumped backwards'
              : `${backwards.length} steps where the keyboard jumped backwards`}{' '}
            (Tab moved earlier on the page, or Shift+Tab moved later). This is a hint about the order of the page, not a
            finding.
          </p>
        </section>
      ) : null}
    </section>
  );
}
