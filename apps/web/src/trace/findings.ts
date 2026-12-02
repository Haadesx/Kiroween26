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
 * Step a "Jump to step" control lands on: the first step that visits one of the finding's
 * nodes. Findings about the start state (a blocked goal) match no step, so they fall back
 * to the beginning of the replay.
 */
export function findingStep(trace: Trace, finding: Finding): number {
  const index = trace.steps.findIndex((step) => finding.nodes.includes(step.node));
  return index >= 0 ? index + 1 : 1;
}
