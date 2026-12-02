import type { Trace } from '@tabquest/core';
import { findingHeading, findingStep } from '../trace/findings';

interface FindingsProps {
  trace: Trace | null;
  onJumpToStep: (step: number) => void;
}

/**
 * Findings are prose first: an <h3> per finding, the explanation from the trace, then a
 * "Jump to step" control that cues the replay at the first step that reaches the finding.
 */
export function Findings({ trace, onJumpToStep }: FindingsProps) {
  const findings = trace?.findings ?? [];

  return (
    <section className="findings" aria-labelledby="findings-heading">
      <h2 id="findings-heading">Findings</h2>
      {findings.length === 0 ? (
        <p className="hint">No findings recorded for this task.</p>
      ) : (
        <ul className="finding-list">
          {findings.map((finding, index) => {
            const step = trace ? findingStep(trace, finding) : 1;
            return (
              <li key={`${finding.kind}-${index}`} className="finding">
                <h3>{findingHeading(finding)}</h3>
                <p>{finding.explanation}</p>
                <button type="button" className="link-button" onClick={() => onJumpToStep(step)}>
                  Jump to step {step}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
