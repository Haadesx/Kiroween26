import type { Trace } from '@tabquest/core';
import { findingHeading, findingStep } from '../trace/findings';

interface FindingsProps {
  trace: Trace | null;
  onJumpToStep: (step: number) => void;
}

/**
 * Findings are prose first: an <h3> per finding, the explanation from the trace, then a
 * "Jump to step" link. The link targets the step's own id so it also scrolls there; the click
 * cues the replay, which sets aria-current="step" on that list item.
 */
export function Findings({ trace, onJumpToStep }: FindingsProps) {
  const findings = trace?.findings ?? [];

  return (
    <section className="findings" aria-labelledby="findings-heading" data-testid="findings">
      <h2 id="findings-heading">Findings</h2>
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
