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
 *
 * `known` lists positions the journey held before step 1 (a blocked finding names its start), so a
 * press that only returns to one of them is not progress even when no edge records the start.
 * When `known` is given it is the authority: guessing the start from the first edge into step 1's
 * node can pick a later edge (B → A listed before S → A) and wrongly pre-mark B as seen.
 */
export function lastProgressStep(trace: Trace, known: readonly string[] = []): number | null {
  const first = trace.steps[0];
  // With no known start, focus before the first press is the source of the edge that recorded step 1.
  const start =
    first === undefined || known.length > 0
      ? undefined
      : trace.edges.find((edge) => edge.to === first.node && edge.key === first.key)?.from;
  const seen = new Set<string>(known);
  if (start !== undefined) seen.add(start);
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
 * A blocked goal names the start state. A step that visits it only returned to the start, so the
 * link always lands where the journey last made progress (G-74), never on a first visit to its
 * node. Any other finding lands on the first step that visits one of its nodes, and gets no link
 * when no step does, rather than a jump to an unrelated step 1.
 */
export function findingStep(trace: Trace, finding: Finding): number | null {
  if (finding.kind === 'blocked') return lastProgressStep(trace, finding.nodes);
  const index = trace.steps.findIndex((step) => finding.nodes.includes(step.node));
  return index >= 0 ? index + 1 : null;
}
