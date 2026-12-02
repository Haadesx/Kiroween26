// Trace comparison for `tabquest replay` (AT4 determinism, made visible).
//
// Wall-clock numbers legitimately differ between runs, so they are ignored: `recordedAt`,
// `stats.ms` and `steps[].t`. Everything an audit depends on — the node set, the edge set and
// the findings — is compared exactly.
import type { Finding, Trace } from '@tabquest/core';

export interface TraceDiff {
  nodes: { added: string[]; removed: string[] };
  edges: { added: string[]; removed: string[] };
  findings: { added: string[]; removed: string[] };
  steps: { added: string[]; removed: string[] };
  identical: boolean;
}

const findingKey = (finding: Finding): string =>
  [finding.kind, finding.container ?? '', finding.nodes.join(','), finding.replay.join(','), finding.explanation].join(
    ' | ',
  );

const findingLabel = (finding: Finding): string => `${finding.kind}: ${finding.explanation}`;

const edgeKey = (edge: Trace['edges'][number]): string => `${edge.from} --${edge.key}--> ${edge.to}`;

const stepKey = (step: Trace['steps'][number]): string => `#${step.i} ${step.key} → ${step.node}`;

/** Multiset difference: repeated labels are counted, order does not matter. */
function difference(expected: string[], actual: string[]): { added: string[]; removed: string[] } {
  const counts = new Map<string, number>();
  for (const label of expected) counts.set(label, (counts.get(label) ?? 0) + 1);
  for (const label of actual) counts.set(label, (counts.get(label) ?? 0) - 1);

  const added: string[] = [];
  const removed: string[] = [];
  for (const [label, count] of [...counts.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    for (let i = 0; i < Math.abs(count); i += 1) {
      if (count > 0) removed.push(label);
      else added.push(label);
    }
  }
  return { added, removed };
}

/** Compare an expected (recorded) trace with a fresh one, ignoring timing fields. */
export function diffTraces(expected: Trace, actual: Trace): TraceDiff {
  const nodes = difference(Object.keys(expected.nodes).sort(), Object.keys(actual.nodes).sort());
  const edges = difference(expected.edges.map(edgeKey).sort(), actual.edges.map(edgeKey).sort());
  const findings = difference(expected.findings.map(findingKey).sort(), actual.findings.map(findingKey).sort());
  const steps = difference(expected.steps.map(stepKey), actual.steps.map(stepKey));

  const identical =
    nodes.added.length === 0 &&
    nodes.removed.length === 0 &&
    edges.added.length === 0 &&
    edges.removed.length === 0 &&
    findings.added.length === 0 &&
    findings.removed.length === 0 &&
    steps.added.length === 0 &&
    steps.removed.length === 0;

  return { nodes, edges, findings, steps, identical };
}

const MAX_LINES_PER_SECTION = 8;

function section(
  title: string,
  expectedCount: number,
  actualCount: number,
  diff: { added: string[]; removed: string[] },
): string[] {
  const lines = [`  ${title}: ${expectedCount} recorded, ${actualCount} fresh`];
  const entries = [...diff.removed.map((label) => `    - ${label}`), ...diff.added.map((label) => `    + ${label}`)];
  if (entries.length === 0) return lines;
  const shown = entries.slice(0, MAX_LINES_PER_SECTION);
  const hidden = entries.length - shown.length;
  return [...lines, ...shown, ...(hidden > 0 ? [`    … ${hidden} more`] : [])];
}

/** Readable diff, one block per trace. Empty lines separate traces in a directory run. */
export function formatDiff(path: string, expected: Trace, actual: Trace, diff: TraceDiff): string[] {
  const index = new Map([...expected.findings, ...actual.findings].map((finding) => [findingKey(finding), finding]));
  const label = (key: string): string => {
    const finding = index.get(key);
    return finding === undefined ? key : findingLabel(finding);
  };

  const lines = [
    `trace ${path}`,
    `  task: ${expected.task.id}`,
    ...section('nodes', Object.keys(expected.nodes).length, Object.keys(actual.nodes).length, diff.nodes),
    ...section('edges', expected.edges.length, actual.edges.length, diff.edges),
    ...section('findings', expected.findings.length, actual.findings.length, {
      added: diff.findings.added.map(label),
      removed: diff.findings.removed.map(label),
    }),
    ...section('steps', expected.steps.length, actual.steps.length, diff.steps),
    diff.identical ? '  identical' : '  DIFFERENT',
  ];
  return lines;
}
