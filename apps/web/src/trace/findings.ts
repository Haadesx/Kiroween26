import type { Finding, FindingKind, Trace } from '@tabquest/core';

/** Spoken/visible label per finding kind; the wording carries the meaning, not the colour. */
export const FINDING_LABEL: Record<FindingKind, string> = {
  trap: 'Keyboard trap',
  blocked: 'Blocked goal',
  'intentional-loop': 'Intentional loop',
  completed: 'Task completed',
  'focus-lost': 'Focus lost',
};

export function findingLabel(kind: FindingKind): string {
  return FINDING_LABEL[kind];
}

export function findingHeading(finding: Finding): string {
  const label = FINDING_LABEL[finding.kind];
  return finding.container ? `${label} in '${finding.container}'` : label;
}

/**
 * The last step whose press moved focus somewhere the journey had not been yet: past it, the
 * replay only revisits focus positions (cycling in a trap, or a key that changes nothing). This is
 * where the journey was last able to progress. Null when no step ever reached a new position.
 */
export function lastProgressStep(trace: Trace): number | null {
  const first = trace.steps[0];
  // Focus before the first press is the source of the edge that recorded step 1.
  const start =
    first === undefined
      ? undefined
      : trace.edges.find((edge) => edge.to === first.node && edge.key === first.key)?.from;
  const seen = new Set<string>(start === undefined ? [] : [start]);
  let last: number | null = null;
  trace.steps.forEach((step, index) => {
    if (seen.has(step.node)) return;
    seen.add(step.node);
    last = index + 1;
  });
  return last;
}

/**
 * Step a "Jump to step" control lands on, or null when no step is a useful target.
 *
 * A finding a step visits lands on the first such step. A blocked goal is about the start state,
 * which no step visits; step 1 told the reader nothing, so it lands where the journey last made
 * progress instead (G-74). Any other finding no step visits gets no link rather than a jump to an
 * unrelated step 1.
 */
export function findingStep(trace: Trace, finding: Finding): number | null {
  const index = trace.steps.findIndex((step) => finding.nodes.includes(step.node));
  if (index >= 0) return index + 1;
  if (finding.kind === 'blocked') return lastProgressStep(trace);
  return null;
}
