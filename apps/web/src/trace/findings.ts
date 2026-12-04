import type { Finding, FindingKind, NodeId, Trace } from '@tabquest/core';

/** Spoken/visible label per finding kind; the wording carries the meaning, not the colour. */
export const FINDING_LABEL: Record<FindingKind, string> = {
  trap: 'Keyboard trap',
  blocked: 'Goal not reached',
  'intentional-loop': 'Loop with a way out',
  completed: 'Task completed',
  'focus-lost': 'Keyboard lost',
};

export function findingLabel(kind: FindingKind): string {
  return FINDING_LABEL[kind];
}

export function findingHeading(finding: Finding): string {
  const label = FINDING_LABEL[finding.kind];
  return finding.container ? `${label} in '${finding.container}'` : label;
}

/** The goal in the page's own words: the text a finished task shows, else the task's title. */
export function goalText(trace: Trace): string {
  const goal = trace.task.goal;
  return goal.type === 'textVisible' ? goal.text : trace.task.title;
}

// An unnamed control is still named by what it is ("an unnamed text box"), so the sentence says where.
const controlName = (trace: Trace, node: NodeId): string => {
  const focus = trace.nodes[node]?.focus;
  const name = focus?.name.trim();
  if (name !== undefined && name.length > 0) return `“${name}”`;
  const role = (focus?.role ?? '').replace('textbox', 'text box');
  return role.length > 0 ? `an unnamed ${role}` : 'an unnamed control';
};

/** "Email and Join", "Email, Join and Close": the controls as one plain list. */
function nameList(names: readonly string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * The finding in the words a customer would use, built from the trace's own fields. The core's
 * explanation is written for people who already know what a focus graph is ("focus cycles through
 * 2 control(s) ... page-level focus"), so the web app says the same thing plainly instead.
 */
export function plainExplanation(trace: Trace, finding: Finding): string {
  switch (finding.kind) {
    case 'trap': {
      const names = nameList(finding.nodes.map((node) => controlName(trace, node)));
      if (finding.nodes.length === 1) {
        return finding.container === null
          ? `The keyboard is stuck on ${names}: no key gets it out.`
          : `In the “${finding.container}” popup the keyboard is stuck on ${names}: no key gets it out.`;
      }
      return finding.container === null
        ? `The keyboard goes round ${names}, and no key gets it out.`
        : `In the “${finding.container}” popup the keyboard goes round ${names}, and no key gets it out.`;
    }
    case 'blocked':
      return `“${goalText(trace)}” never appears: no key from any of the ${Object.keys(trace.nodes).length} places reached leads there.`;
    case 'intentional-loop': {
      const inside = new Set(finding.nodes);
      const escape = trace.edges.find((edge) => inside.has(edge.from) && !inside.has(edge.to) && edge.key === 'Escape');
      const where = finding.container === null ? 'The popup' : `The “${finding.container}” popup`;
      return escape === undefined
        ? `${where} keeps the keyboard inside on purpose, but a key takes the keyboard out of it, so it is not a trap.`
        : `${where} keeps the keyboard inside on purpose, and Escape takes the keyboard out of it, so it is not a trap.`;
    }
    case 'completed':
      return `The task can be finished with the keyboard alone, in ${finding.replay.length} ${
        finding.replay.length === 1 ? 'key press' : 'key presses'
      }.`;
    case 'focus-lost':
      return 'The keyboard is dropped on the page itself after the page changed, so the next Tab starts from the top.';
  }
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
