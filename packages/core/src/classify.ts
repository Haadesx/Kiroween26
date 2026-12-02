import type { Finding, Graph, MacroId, NodeId, Trace } from './types.js';
import { scc } from './scc.js';
import { bfsFrom, shortestReplay } from './replayPlan.js';

const label = (nodes: Trace['nodes'], id: NodeId): string => {
  const focus = nodes[id]?.focus;
  return focus ? `'${focus.name || focus.tag}' ${focus.role ?? focus.tag}` : id;
};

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
  macros?: Trace['macros'],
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
  // Older graph-only callers can infer a modal from observed focus inside it. The recorded
  // signature also covers a modal that never received focus, or a probe that only reached body.
  const observedDialogs = new Map<MacroId, string[]>();
  if (macros === undefined) {
    for (const { macro, focus } of Object.values(nodes)) {
      if (focus.inDialog === null) continue;
      const names = observedDialogs.get(macro) ?? [];
      names.push(focus.inDialog);
      observedDialogs.set(macro, names);
    }
  }
  const dialogsAt = (id: NodeId) => {
    const entry = nodes[id];
    return entry && (macros?.[entry.macro]?.openDialogs ?? observedDialogs.get(entry.macro) ?? []);
  };

  // A return to initial focus is evidence only if it was outside a modal and did not itself
  // belong to a confined cycle. Ordinary page rings on any view recover through body instead.
  const startRing = rings.find((component) => component.includes(start));
  const startCycles = (startRing?.length ?? 0) > 1 || (tabOnly.out.get(start) ?? []).some((edge) => edge.to === start);
  const canRecover = new Set(reachableGoals);
  if (!startCycles && dialogsAt(start)?.length === 0) canRecover.add(start);
  for (const node of reach.keys()) {
    if (nodes[node]?.focus.isBody && dialogsAt(node)?.length === 0) canRecover.add(node);
  }
  // Reverse all-key reachability from the recovery positions gives the verdict for every ring.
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

  for (const component of rings) {
    if (!reach.has(component[0]!)) continue;
    const inComponent = new Set(component);
    const internal = component.flatMap((node) => tabOnly.out.get(node) ?? []).filter((e) => inComponent.has(e.to));
    if (internal.length === 0) continue; // unexplored leaf, not a loop

    // Native <dialog> can Tab out to <body> while still open (#15), so body vertices don't vote on
    // the dialog name. They stay in the ring itself.
    const dialogs = new Set(
      component.filter((node) => !nodes[node]?.focus.isBody).map((node) => nodes[node]?.focus.inDialog ?? null),
    );
    const dialog = dialogs.size === 1 ? [...dialogs][0]! : null;
    const escapes = canRecover.has(component[0]!);
    if (!truncated && !escapes) {
      findings.push({
        kind: 'trap',
        nodes: component,
        container: dialog,
        replay: shortestReplay(g, start, component[0]!) ?? [],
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
        if (inComponent.has(edge.to) || !canRecover.has(edge.to) || dialogsAt(edge.to)?.includes(dialog) !== false) {
          return false;
        }
        return (
          edge.key === 'Escape' ||
          ((edge.key === 'Enter' || edge.key === 'Space') &&
            ['button', 'link'].includes(nodes[edge.from]?.focus.role ?? ''))
        );
      });
    if (exit) {
      findings.push({
        kind: 'intentional-loop',
        nodes: component,
        container: dialog,
        replay: shortestReplay(g, start, component[0]!) ?? [],
        explanation: `Focus loops inside dialog '${dialog}', but ${exit.key} on ${label(nodes, exit.from)} leaves it — a focus loop isn't a trap if you can leave.`,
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
      explanation: `Task completed keyboard-only in ${goal.keys.length} key presses.`,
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
      explanation: `The goal was never reached with the tested keys (${reach.size} reachable focus positions).${arrowHint}`,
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
