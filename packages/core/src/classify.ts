import type { Finding, Graph, NodeId, Trace } from './types.js';
import { scc } from './scc.js';
import { bfsFrom, shortestReplay } from './replayPlan.js';

const label = (nodes: Trace['nodes'], id: NodeId): string => {
  const focus = nodes[id]?.focus;
  return focus ? `'${focus.name || focus.tag}' ${focus.role ?? focus.tag}` : id;
};

/** "1 key press", "2 key presses": a count of one takes the singular (Requirement 11.5). */
const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

const arrowKeyRoles = new Set(['radio', 'tab', 'menuitem', 'menuitemradio', 'menuitemcheckbox', 'option']);

/**
 * Rings are SCCs over Tab/Shift+Tab only. Using all keys would merge a dialog with its opener
 * through the Escape edge and hide the very loop we need to report (#15); exits are judged
 * afterwards on edges of every key.
 */
export function classify(
  g: Graph,
  start: NodeId,
  goalNodes: Set<NodeId>,
  nodes: Trace['nodes'],
  truncated: boolean,
): Finding[] {
  const findings: Finding[] = [];
  const reach = bfsFrom(g, start);
  const reachableGoals = [...goalNodes].filter((node) => reach.has(node)).sort();

  const tabOnly: Graph = {
    nodes: g.nodes,
    out: new Map(
      [...g.out].map(([node, edges]) => [node, edges.filter((e) => e.key === 'Tab' || e.key === 'Shift+Tab')]),
    ),
  };
  const rings = scc(tabOnly);
  const pageBoundaries = new Set<NodeId>();
  // Body focus after blur or at startup is ambiguous. A Tab boundary reached from an
  // out-of-modal control is positive evidence of ordinary page-level navigation on that view.
  for (const [from, edges] of tabOnly.out) {
    const source = nodes[from]?.focus;
    if (!reach.has(from) || !source || source.isBody || source.inDialog !== null) continue;
    for (const { to } of edges) {
      if (nodes[to]?.focus.isBody) pageBoundaries.add(to);
    }
  }
  // Reverse all-key reachability from the recovery positions gives the verdict for every ring.
  const canRecover = new Set([...reachableGoals, ...pageBoundaries]);
  const incoming = new Map<NodeId, NodeId[]>();
  for (const edges of g.out.values()) {
    for (const { from, to } of edges) {
      const predecessors = incoming.get(to) ?? [];
      predecessors.push(from);
      incoming.set(to, predecessors);
    }
  }
  for (const node of canRecover) {
    for (const predecessor of incoming.get(node) ?? []) canRecover.add(predecessor);
  }

  // An intentional exit must have a path after leaving that doesn't rely on first returning
  // to the ring and taking a different exit. This also prevents a blur from being named the exit.
  function recoversOutside(from: NodeId, ring: Set<NodeId>, dialog: string): boolean {
    const visited = new Set([from]);
    for (const node of visited) {
      const focus = nodes[node]?.focus;
      if (pageBoundaries.has(node) || (goalNodes.has(node) && focus && !focus.isBody && focus.inDialog !== dialog)) {
        return true;
      }
      for (const edge of g.out.get(node) ?? []) {
        if (!ring.has(edge.to) && canRecover.has(edge.to)) visited.add(edge.to);
      }
    }
    return false;
  }

  for (const component of rings) {
    const first = component[0]!;
    if (!reach.has(first) || component.every((node) => nodes[node]?.focus.isBody)) continue;
    const inComponent = new Set(component);
    const internal = component.flatMap((node) => tabOnly.out.get(node) ?? []).filter((e) => inComponent.has(e.to));
    if (internal.length === 0) continue; // unexplored leaf, not a loop

    // Native <dialog> can Tab out to <body> while still open (#15), so body vertices don't vote on
    // the dialog name. They stay in the ring itself.
    const dialogs = new Set(
      component.filter((node) => !nodes[node]?.focus.isBody).map((node) => nodes[node]?.focus.inDialog ?? null),
    );
    const dialog = dialogs.size === 1 ? [...dialogs][0]! : null;
    const escapes = canRecover.has(first);
    if (!truncated && !escapes) {
      findings.push({
        kind: 'trap',
        nodes: component,
        container: dialog,
        replay: shortestReplay(g, start, first) ?? [],
        explanation: `Keyboard trap${dialog ? ` in dialog '${dialog}'` : ''}: focus cycles through ${component.length} control(s) (${component
          .map((node) => label(nodes, node))
          .join(', ')}). The tested keys offer no route to page-level focus or the goal.`,
      });
      continue;
    }

    if (!dialog || !escapes) continue;
    const exit = component
      .flatMap((node) => g.out.get(node) ?? [])
      .find((edge) => {
        const target = nodes[edge.to]?.focus;
        if (inComponent.has(edge.to) || !target || target.inDialog === dialog || !canRecover.has(edge.to)) {
          return false;
        }
        // An Escape/activation landing on body is only the start of a route out.
        const qualifies =
          edge.key === 'Escape' ||
          ((edge.key === 'Enter' || edge.key === 'Space') &&
            ['button', 'link'].includes(nodes[edge.from]?.focus.role ?? ''));
        return qualifies && recoversOutside(edge.to, inComponent, dialog);
      });
    if (exit) {
      findings.push({
        kind: 'intentional-loop',
        nodes: component,
        container: dialog,
        replay: shortestReplay(g, start, first) ?? [],
        explanation: `Focus loops inside dialog '${dialog}', but ${exit.key} on ${label(nodes, exit.from)} gives a route to page-level focus or the goal — a focus loop isn't a trap if you can leave.`,
      });
    }
  }

  const goal = reachableGoals
    .map((node) => ({ node, keys: shortestReplay(g, start, node)! }))
    .sort((a, b) => a.keys.length - b.keys.length)[0];
  if (goal) {
    findings.push({
      kind: 'completed',
      nodes: [goal.node],
      container: null,
      replay: goal.keys,
      explanation: `Task completed keyboard-only in ${count(goal.keys.length, 'key press', 'key presses')}.`,
    });
  } else if (!truncated) {
    const roles = [...new Set([...reach.keys()].map((node) => nodes[node]?.focus.role ?? ''))]
      .filter((role) => arrowKeyRoles.has(role))
      .sort();
    const arrowHint = roles.length > 0 ? ` Arrow keys may be needed for the ${roles.join(', ')} controls reached.` : '';
    findings.push({
      kind: 'blocked',
      nodes: [start],
      container: null,
      replay: [],
      explanation: `The goal was never reached with the tested keys (${count(reach.size, 'reachable focus position', 'reachable focus positions')}).${arrowHint}`,
    });
  }

  const lost = [...reach.keys()].filter(
    (node) =>
      nodes[node]?.focus.isBody &&
      [...g.out.values()].flat().some((e) => e.to === node && nodes[e.from]?.macro !== nodes[node]?.macro),
  );
  if (lost.length > 0) {
    findings.push({
      kind: 'focus-lost',
      nodes: lost.sort(),
      container: null,
      replay: shortestReplay(g, start, lost[0]!) ?? [],
      explanation: 'Focus fell back to the page body after the page changed.',
    });
  }

  return findings;
}
