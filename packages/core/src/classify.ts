import type { Finding, Graph, NodeId, Trace } from './types.js';
import { scc } from './scc.js';
import { bfsFrom, shortestReplay } from './replayPlan.js';

const label = (nodes: Trace['nodes'], id: NodeId): string => {
  const focus = nodes[id]?.focus;
  return focus ? `'${focus.name || focus.tag}' ${focus.role ?? focus.tag}` : id;
};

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
  // The page's top-level ring is the one the first Tab from `start` lands in (start is often <body>).
  const firstTab = (g.out.get(start) ?? []).find((e) => e.key === 'Tab')?.to ?? start;
  const topRing = new Set(rings.find((component) => component.includes(firstTab)) ?? [start]);

  // The same dialog is recorded once per macro state, so several Tab rings can share a container.
  // The audit reports one trap per dialog, with the union of its nodes and the shortest replay.
  const trapIndexByContainer = new Map<string, number>();
  const explainTrap = (container: string | null, component: NodeId[]): string => {
    const states = new Set(component.map((node) => nodes[node]?.macro ?? node)).size;
    if (states === 1) {
      return `Keyboard trap${container ? ` in dialog '${container}'` : ''}: focus cycles through ${component.length} control(s) (${component
        .map((node) => label(nodes, node))
        .join(', ')}) and no key (Tab, Shift+Tab, Enter, Space, Escape) leaves.`;
    }
    const controls = [...new Set(component.map((node) => label(nodes, node)))];
    return `Keyboard trap in dialog '${container}': focus cycles through ${controls.length} control(s) (${controls.join(', ')}) across ${states} recorded states, and no key (Tab, Shift+Tab, Enter, Space, Escape) leaves.`;
  };

  for (const component of rings) {
    if (!reach.has(component[0]!)) continue;
    const inComponent = new Set(component);
    const internal = component
      .flatMap((node) => tabOnly.out.get(node) ?? [])
      .filter((e) => inComponent.has(e.to));
    if (internal.length === 0) continue; // unexplored leaf, not a loop

    const leaving = component.flatMap((node) => g.out.get(node) ?? []).filter((e) => !inComponent.has(e.to));
    // Native <dialog> can Tab out to <body> while still open (#15), so body vertices don't vote on
    // the dialog name. They stay in the ring itself.
    const dialogs = new Set(
      component.filter((node) => !nodes[node]?.focus.isBody).map((node) => nodes[node]?.focus.inDialog ?? null),
    );
    const dialog = dialogs.size === 1 ? [...dialogs][0]! : null;
    const replay = shortestReplay(g, start, component[0]!) ?? [];
    const closure = bfsFrom(g, component[0]!);
    const escapes = [start, ...topRing, ...goalNodes].some((node) => closure.has(node));
    const exit = leaving.find(
      (e) =>
        e.key === 'Escape' ||
        ((e.key === 'Enter' || e.key === 'Space') &&
          ['button', 'link'].includes(nodes[e.from]?.focus.role ?? '')),
    );

    // A qualifying exit is proof the ring can be left, whatever the container. The stub only
    // honoured exits for dialog rings, which turned fragmented page rings into false traps.
    if (!exit && !truncated && !inComponent.has(start) && !component.some((n) => topRing.has(n)) && !escapes) {
      if (dialog === null) {
        findings.push({
          kind: 'trap',
          nodes: component,
          container: null,
          replay,
          explanation: explainTrap(null, component),
        });
      } else {
        const existingIndex = trapIndexByContainer.get(dialog);
        if (existingIndex === undefined) {
          trapIndexByContainer.set(dialog, findings.length);
          findings.push({
            kind: 'trap',
            nodes: component,
            container: dialog,
            replay,
            explanation: explainTrap(dialog, component),
          });
        } else {
          const existing = findings[existingIndex]!;
          existing.nodes = [...new Set([...existing.nodes, ...component])].sort();
          if (replay.length < existing.replay.length) existing.replay = replay;
          existing.explanation = explainTrap(dialog, existing.nodes);
        }
      }
      continue;
    }

    if (dialog && exit) {
      findings.push({
        kind: 'intentional-loop',
        nodes: component,
        container: dialog,
        replay,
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
    findings.push({
      kind: 'blocked',
      nodes: [start],
      container: null,
      replay: [],
      explanation: `The goal was never reached in ${reach.size} reachable focus positions; the target is likely not keyboard-focusable.`,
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
