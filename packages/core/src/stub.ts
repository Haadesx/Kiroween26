// TEMPORARY — replaced by Kiro core (G-15).
// Owned by hades-claude-orch. Exists so explorer/CLI/web workers can build and test against `CoreApi`
// before the Kiro-authored implementation lands. index.ts picks which implementation is exported.
import type { CoreApi, DomSignature, Edge, Finding, Graph, Key, NodeId, Predicate, PredicateContext, Trace } from './types.js';

function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function stateHash(sig: DomSignature): string {
  return fnv1a(JSON.stringify([sig.url, sig.openDialogs, sig.expanded, sig.focusableHash]));
}

function buildGraph(nodes: Trace['nodes'], edges: Edge[]): Graph {
  const out = new Map<NodeId, Edge[]>();
  const all = new Set<NodeId>(Object.keys(nodes));
  for (const e of edges) {
    all.add(e.from);
    all.add(e.to);
    const list = out.get(e.from) ?? [];
    list.push(e);
    out.set(e.from, list);
  }
  return { out, nodes: all };
}

// Iterative Tarjan; components come out in reverse topological order.
function scc(g: Graph): NodeId[][] {
  const index = new Map<NodeId, number>();
  const low = new Map<NodeId, number>();
  const onStack = new Set<NodeId>();
  const stack: NodeId[] = [];
  const result: NodeId[][] = [];
  let counter = 0;
  for (const root of [...g.nodes].sort()) {
    if (index.has(root)) continue;
    const work: { v: NodeId; i: number }[] = [{ v: root, i: 0 }];
    index.set(root, counter);
    low.set(root, counter++);
    stack.push(root);
    onStack.add(root);
    while (work.length > 0) {
      const frame = work[work.length - 1]!;
      const edges = g.out.get(frame.v) ?? [];
      if (frame.i < edges.length) {
        const w = edges[frame.i++]!.to;
        if (!index.has(w)) {
          index.set(w, counter);
          low.set(w, counter++);
          stack.push(w);
          onStack.add(w);
          work.push({ v: w, i: 0 });
        } else if (onStack.has(w)) {
          low.set(frame.v, Math.min(low.get(frame.v)!, index.get(w)!));
        }
        continue;
      }
      work.pop();
      const parent = work[work.length - 1];
      if (parent) low.set(parent.v, Math.min(low.get(parent.v)!, low.get(frame.v)!));
      if (low.get(frame.v) === index.get(frame.v)) {
        const comp: NodeId[] = [];
        let w: NodeId;
        do {
          w = stack.pop()!;
          onStack.delete(w);
          comp.push(w);
        } while (w !== frame.v);
        result.push(comp.sort());
      }
    }
  }
  return result;
}

function bfs(g: Graph, from: NodeId): Map<NodeId, { prev: NodeId; key: Key } | null> {
  const seen = new Map<NodeId, { prev: NodeId; key: Key } | null>([[from, null]]);
  const queue = [from];
  for (let q = 0; q < queue.length; q++) {
    const v = queue[q]!;
    for (const e of g.out.get(v) ?? []) {
      if (seen.has(e.to)) continue;
      seen.set(e.to, { prev: v, key: e.key });
      queue.push(e.to);
    }
  }
  return seen;
}

function shortestReplay(g: Graph, from: NodeId, to: NodeId): Key[] | null {
  const seen = bfs(g, from);
  if (!seen.has(to)) return null;
  const keys: Key[] = [];
  for (let step = seen.get(to); step; step = seen.get(step.prev)) keys.push(step.key);
  return keys.reverse();
}

function evaluate(p: Predicate, ctx: PredicateContext): boolean {
  switch (p.type) {
    case 'textVisible':
      return ctx.visibleText.includes(p.text);
    case 'urlMatches':
      return new RegExp(p.pattern).test(ctx.url);
    case 'focused':
      return ctx.focus.role === p.role && ctx.focus.name === p.name;
    case 'all':
      return p.of.every((q) => evaluate(q, ctx));
    case 'any':
      return p.of.some((q) => evaluate(q, ctx));
  }
}

const label = (nodes: Trace['nodes'], id: NodeId): string => {
  const f = nodes[id]?.focus;
  return f ? `'${f.name || f.tag}' ${f.role ?? f.tag}` : id;
};

function classify(g: Graph, start: NodeId, goalNodes: Set<NodeId>, nodes: Trace['nodes'], truncated: boolean): Finding[] {
  const findings: Finding[] = [];
  const reach = bfs(g, start);
  const reachableGoals = [...goalNodes].filter((n) => reach.has(n)).sort();

  // Loops are focus rings: SCCs over Tab/Shift+Tab only. Over all keys, an Escape that returns to the
  // opener would merge the dialog ring with the page and hide it. Exits are then judged on all keys.
  const tabOnly: Graph = {
    nodes: g.nodes,
    out: new Map([...g.out].map(([n, es]) => [n, es.filter((e) => e.key === 'Tab' || e.key === 'Shift+Tab')])),
  };
  const rings = scc(tabOnly);
  // The page's top-level ring is the one the first Tab from `start` lands in (start itself is often <body>).
  const firstTab = (g.out.get(start) ?? []).find((e) => e.key === 'Tab')?.to ?? start;
  const topRing = new Set(rings.find((c) => c.includes(firstTab)) ?? [start]);
  for (const comp of rings) {
    if (!reach.has(comp[0]!)) continue;
    const inC = new Set(comp);
    const internal = comp.flatMap((n) => tabOnly.out.get(n) ?? []).filter((e) => inC.has(e.to));
    if (internal.length === 0) continue; // unexplored leaf, not a loop
    const leaving = comp.flatMap((n) => g.out.get(n) ?? []).filter((e) => !inC.has(e.to));
    // Native <dialog> can Tab out to <body> while still open (#15), so body vertices don't vote on the dialog.
    const dialogs = new Set(comp.filter((n) => !nodes[n]?.focus.isBody).map((n) => nodes[n]?.focus.inDialog ?? null));
    const dialog = dialogs.size === 1 ? [...dialogs][0]! : null;
    const replay = shortestReplay(g, start, comp[0]!) ?? [];
    const closure = bfs(g, comp[0]!);
    const escapes = [start, ...topRing, ...goalNodes].some((n) => closure.has(n));
    const exit = leaving.find(
      (e) => e.key === 'Escape' || ((e.key === 'Enter' || e.key === 'Space') && ['button', 'link'].includes(nodes[e.from]?.focus.role ?? '')),
    );

    // The canonical trap definition (GOAL Decision 2026-12-02) needs *no* qualifying exit, not just no
    // exit from a dialog: Enter/Space on a button or link that leaves the ring is a real way out, even
    // when it lands on a dead end. A truncated graph has incomplete exit evidence (#4).
    if (exit === undefined && !truncated && !inC.has(start) && !comp.some((n) => topRing.has(n)) && !escapes) {
      findings.push({
        kind: 'trap',
        nodes: comp,
        container: dialog,
        replay,
        explanation: `Keyboard trap${dialog ? ` in dialog '${dialog}'` : ''}: focus cycles through ${comp.length} control(s) (${comp
          .map((n) => label(nodes, n))
          .join(', ')}) and no key (Tab, Shift+Tab, Enter, Space, Escape) leaves.`,
      });
      continue;
    }
    if (dialog && exit) {
      findings.push({
        kind: 'intentional-loop',
        nodes: comp,
        container: dialog,
        replay,
        explanation: `Focus loops inside dialog '${dialog}', but ${exit.key} on ${label(nodes, exit.from)} leaves it — a focus loop isn't a trap if you can leave.`,
      });
    }
  }

  const goal = reachableGoals
    .map((n) => ({ n, keys: shortestReplay(g, start, n)! }))
    .sort((a, b) => a.keys.length - b.keys.length)[0];
  if (goal) {
    findings.push({ kind: 'completed', nodes: [goal.n], container: null, replay: goal.keys, explanation: `Task completed keyboard-only in ${goal.keys.length} key presses.` });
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
    (n) => nodes[n]?.focus.isBody && [...g.out.values()].flat().some((e) => e.to === n && nodes[e.from]?.macro !== nodes[n]?.macro),
  );
  if (lost.length > 0) {
    findings.push({ kind: 'focus-lost', nodes: lost.sort(), container: null, replay: shortestReplay(g, start, lost[0]!) ?? [], explanation: 'Focus fell back to the page body after the page changed.' });
  }
  return findings;
}

export const stubCore: CoreApi = { stateHash, buildGraph, scc, classify, evaluate, shortestReplay };
