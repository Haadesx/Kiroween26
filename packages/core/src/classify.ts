import type { Finding, Graph, NodeId, Trace } from './types.js';
import { scc } from './scc.js';
import { bfsFrom, shortestReplay } from './replayPlan.js';

const label = (nodes: Trace['nodes'], id: NodeId): string => {
  const focus = nodes[id]?.focus;
  return focus ? `'${focus.name || focus.tag}' ${focus.role ?? focus.tag}` : id;
};

type UrlOf = (node: NodeId) => string | undefined;

/**
 * Rings are SCCs over Tab/Shift+Tab only. Using all keys would merge a dialog with its opener
 * through the Escape edge and hide the very loop we need to report (#15); exits are judged
 * afterwards on edges of every key.
 *
 * Without a URL table this is the frozen CoreApi behaviour: one finding per ring. `classifyWithMacros`
 * adds URL-aware collapsing and navigation-aware focus-lost without changing this function.
 */
export function classify(
  g: Graph,
  start: NodeId,
  goalNodes: Set<NodeId>,
  nodes: Trace['nodes'],
  truncated: boolean,
): Finding[] {
  return classifyWith(g, start, goalNodes, nodes, truncated, undefined);
}

/**
 * URL-aware variant for callers that have the trace's macro table (the explorer). The same dialog
 * is recorded once per macro state; this reports one finding per equivalent (kind, URL, container,
 * controls), keeping the whole shortest-witness ring so nodes[0] is where its replay lands. A body
 * arrival is only `focus-lost` when the URL did not change, i.e. the same document changed state.
 */
export function classifyWithMacros(
  g: Graph,
  start: NodeId,
  goalNodes: Set<NodeId>,
  nodes: Trace['nodes'],
  truncated: boolean,
  macros: Trace['macros'],
): Finding[] {
  return classifyWith(g, start, goalNodes, nodes, truncated, (node) => {
    const macro = nodes[node]?.macro;
    return macro === undefined ? undefined : macros[macro]?.url;
  });
}

function classifyWith(
  g: Graph,
  start: NodeId,
  goalNodes: Set<NodeId>,
  nodes: Trace['nodes'],
  truncated: boolean,
  urlOf: UrlOf | undefined,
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

  const controlsKey = (component: NodeId[]): string =>
    JSON.stringify(
      component
        .filter((node) => !nodes[node]?.focus.isBody)
        .map((node) => {
          const focus = nodes[node]?.focus;
          return [focus?.selector ?? node, focus?.role ?? null, focus?.name ?? null];
        })
        .sort(),
    );
  const uniformUrl = (component: NodeId[]): string | undefined => {
    if (urlOf === undefined) return undefined;
    const urls = new Set(
      component.map((node) => urlOf(node)).filter((url): url is string => url !== undefined),
    );
    return urls.size === 1 ? [...urls][0]! : undefined;
  };
  // Equivalence mirrors the explorer's trap dedupe: same kind, URL, container and controls. The
  // shortest witness wins; a tie goes to the lower node IDs so edge-array order cannot change it.
  const indexBySignature = new Map<string, number>();
  const pushOrMerge = (finding: Finding): void => {
    const url = uniformUrl(finding.nodes);
    if (url === undefined || finding.container === null) {
      findings.push(finding);
      return;
    }
    const key = JSON.stringify([finding.kind, url, finding.container, controlsKey(finding.nodes)]);
    const index = indexBySignature.get(key);
    if (index === undefined) {
      indexBySignature.set(key, findings.length);
      findings.push(finding);
      return;
    }
    const existing = findings[index]!;
    const shorter = finding.replay.length < existing.replay.length;
    const sameLengthAndEarlier =
      finding.replay.length === existing.replay.length &&
      finding.nodes.join('\u0000') < existing.nodes.join('\u0000');
    if (shorter || sameLengthAndEarlier) findings[index] = finding;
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

    // A qualifying exit is proof the ring can be left, whatever the container. Checking it only
    // for dialog rings turned fragmented page rings into false traps; truncation is also never
    // proof of no exit (#4).
    if (!exit && !truncated && !inComponent.has(start) && !component.some((n) => topRing.has(n)) && !escapes) {
      pushOrMerge({
        kind: 'trap',
        nodes: component,
        container: dialog,
        replay,
        explanation: `Keyboard trap${dialog ? ` in dialog '${dialog}'` : ''}: focus cycles through ${component.length} control(s) (${component
          .map((node) => label(nodes, node))
          .join(', ')}) and no key (Tab, Shift+Tab, Enter, Space, Escape) leaves.`,
      });
      continue;
    }

    if (dialog && exit) {
      pushOrMerge({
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

  const lost = [...reach.keys()].filter((node) => {
    if (!nodes[node]?.focus.isBody) return false;
    const targetUrl = urlOf?.(node);
    return [...g.out.values()]
      .flat()
      .some(
        (e) =>
          e.to === node &&
          nodes[e.from]?.macro !== nodes[node]?.macro &&
          (targetUrl === undefined || urlOf?.(e.from) === targetUrl),
      );
  });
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
