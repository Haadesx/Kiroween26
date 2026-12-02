import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { core } from './index.js';
import type { DomSignature, Edge, Finding, Graph, Key, NodeId, Trace } from './types.js';
import {
  NUM_RUNS,
  bodyFocus,
  domSignatureArb,
  escapableRingArb,
  focus,
  keyArb,
  randomGraphArb,
  trapRingArb,
  type RandomGraph,
} from './test-arbitraries.js';

// Kiro-authored property suite (spec focus-graph-core, Requirement 14, Properties 11-16). The
// oracles below (walkers, reachability, BFS) are written here and deliberately do not call
// scc.ts, replayPlan.ts or classify.ts, so agreement with the implementation is real evidence.

const run = { numRuns: NUM_RUNS };
const isTabKey = (key: Key): boolean => key === 'Tab' || key === 'Shift+Tab';

const graphOf = (c: Pick<RandomGraph, 'nodes' | 'edges'>): Graph => core.buildGraph(c.nodes, c.edges);

/** Nodes reachable from `from` (inclusive) along edges accepted by `use`; plain DFS over the edge list. */
const reachable = (edges: Edge[], from: NodeId, use: (e: Edge) => boolean = () => true): Set<NodeId> => {
  const seen = new Set<NodeId>([from]);
  const todo = [from];
  while (todo.length > 0) {
    const at = todo.pop()!;
    for (const e of edges) {
      if (e.from === at && use(e) && !seen.has(e.to)) {
        seen.add(e.to);
        todo.push(e.to);
      }
    }
  }
  return seen;
};

/** Edge-list graph with a dense mix of Tab edges, so rings and traps actually occur. */
const denseGraphArb: fc.Arbitrary<RandomGraph> = fc.integer({ min: 2, max: 7 }).chain((size) => {
  const idx = fc.integer({ min: 0, max: size - 1 });
  const key = fc.oneof(
    { weight: 6, arbitrary: fc.constantFrom<Key>('Tab', 'Shift+Tab') },
    { weight: 1, arbitrary: keyArb },
  );
  return fc
    .record({
      names: fc.array(fc.constantFrom<string | null>(null, 'A', 'B'), { minLength: size, maxLength: size }),
      roles: fc.array(fc.constantFrom('button', 'link', 'textbox'), { minLength: size, maxLength: size }),
      raw: fc.array(fc.tuple(idx, key, idx), { maxLength: 20 }),
      start: idx,
      goals: fc.uniqueArray(idx, { maxLength: 2 }),
    })
    .map(({ names, roles, raw, start, goals }) => {
      const nodes: Trace['nodes'] = {};
      for (let i = 0; i < size; i++) {
        nodes[`n${i}`] = { macro: 'm', focus: i === start ? bodyFocus : focus(`n${i}`, names[i]!, roles[i]!) };
      }
      const seen = new Set<string>(); // one next position per (from, key)
      const edges = raw
        .map(([f, k, t]): Edge => ({ from: `n${f}`, key: k, to: `n${t}` }))
        .filter((e) => !seen.has(`${e.from}|${e.key}`) && seen.add(`${e.from}|${e.key}`));
      return { nodes, edges, start: `n${start}`, goalNodes: new Set(goals.map((g) => `n${g}`)) };
    });
});

describe('Property 11 - rings are the Tab/Shift+Tab SCCs', () => {
  it(`matches brute-force mutual reachability on the Tab subgraph (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(denseGraphArb, (c) => {
        const tabEdges = c.edges.filter((e) => isTabKey(e.key));
        const tabGraph = graphOf({ nodes: c.nodes, edges: tabEdges });
        const components = core.scc(tabGraph);

        const expected = new Map<NodeId, string>();
        for (const node of tabGraph.nodes) {
          const mutual = [...reachable(tabEdges, node)].filter((other) => reachable(tabEdges, other).has(node)).sort();
          expected.set(node, JSON.stringify(mutual));
        }
        const actual = new Map<NodeId, string>();
        for (const component of components) {
          for (const node of component) actual.set(node, JSON.stringify([...component].sort()));
        }
        expect(actual).toEqual(expected);
        expect(components.flat().length).toBe(tabGraph.nodes.size); // a partition: no node twice
      }),
      run,
    );
  });
});

// One dialog ring with exactly one qualifying exit chosen by the generator.
const exitRingArb = fc
  .record({
    dialog: fc.constantFrom('A', 'B'),
    size: fc.integer({ min: 2, max: 5 }),
    withBody: fc.boolean(),
    exitKey: fc.constantFrom<Key>('Escape', 'Enter', 'Space'),
    exitFrom: fc.nat({ max: 4 }),
    exitRole: fc.constantFrom('button', 'link'),
    toDeadEnd: fc.boolean(),
  })
  .map((p) => {
    const ring: NodeId[] = Array.from({ length: p.size }, (_, i) => `r${i}`);
    const nodes: Trace['nodes'] = {
      start: { macro: 'm', focus: bodyFocus },
      outer: { macro: 'm', focus: focus('outer') },
      after: { macro: 'm2', focus: focus('after') },
    };
    const exitNode = ring[p.exitFrom % p.size]!;
    ring.forEach((id) => {
      // Enter/Space only qualify from a button or link; Escape works from any role.
      const role = id === exitNode ? (p.exitKey === 'Escape' ? 'textbox' : p.exitRole) : 'textbox';
      nodes[id] = { macro: 'm', focus: focus(id, p.dialog, role) };
    });
    if (p.withBody) {
      nodes.ringBody = { macro: 'm', focus: bodyFocus };
      ring.push('ringBody');
    }
    const edges: Edge[] = [
      { from: 'start', key: 'Tab', to: 'outer' },
      { from: 'outer', key: 'Tab', to: 'outer' },
      { from: 'outer', key: 'Enter', to: 'r0' },
      ...ring.map((id, i): Edge => ({ from: id, key: 'Tab', to: ring[(i + 1) % ring.length]! })),
      { from: exitNode, key: p.exitKey, to: p.toDeadEnd ? 'after' : 'outer' },
    ];
    return { nodes, edges, ring, goals: new Set<NodeId>() };
  });

describe('Property 12 - a ring with a qualifying exit is never a trap', () => {
  it(`Escape, or Enter/Space on a button/link, leaves it (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(exitRingArb, fc.boolean(), (c, extraGoal) => {
        const goals = extraGoal ? new Set<NodeId>(['outer']) : c.goals;
        const findings = core.classify(graphOf(c), 'start', goals, c.nodes, false);
        expect(findings.filter((f) => f.kind === 'trap')).toEqual([]);
        expect(findings.some((f) => f.kind === 'intentional-loop' && f.nodes.includes('r0'))).toBe(true);
      }),
      run,
    );
  });

  it(`still holds for the shared escapable ring generator (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(escapableRingArb, (c) => {
        const findings = core.classify(graphOf(c), c.start, c.goalNodes, c.nodes, false);
        expect(findings.some((f) => f.kind === 'trap')).toBe(false);
      }),
      run,
    );
  });
  it(`Enter/Space from a textbox into a dead end does not save a ring (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(trapRingArb, fc.constantFrom<Key>('Enter', 'Space'), (c, key) => {
        const nodes = { ...c.nodes, deadEnd: { macro: 'm2', focus: focus('deadEnd') } };
        const edges: Edge[] = [...c.edges, { from: 't0', key, to: 'deadEnd' }]; // t0 is a textbox
        const kinds = core
          .classify(core.buildGraph(nodes, edges), c.start, c.goalNodes, nodes, false)
          .map((f) => f.kind);
        expect(kinds).toContain('trap');
      }),
      run,
    );
  });
});

describe('Property 13 - truncation never yields a trap', () => {
  it(`holds on arbitrary graphs and goals (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(fc.oneof(randomGraphArb, denseGraphArb), (c) => {
        const findings = core.classify(graphOf(c), c.start, c.goalNodes, c.nodes, true);
        expect(findings.map((f) => f.kind)).not.toContain('trap');
      }),
      run,
    );
  });

  it(`holds on exit-less rings, which are traps once the graph is complete (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(trapRingArb, (c) => {
        const g = graphOf(c);
        expect(core.classify(g, c.start, c.goalNodes, c.nodes, true).map((f) => f.kind)).not.toContain('trap');
        expect(core.classify(g, c.start, c.goalNodes, c.nodes, false).map((f) => f.kind)).toContain('trap');
      }),
      run,
    );
  });
});

/** Follow `keys` from `from`, one edge per (from, key). Returns the final node or null if a key has no edge. */
const walk = (edges: Edge[], from: NodeId, keys: Key[]): NodeId | null => {
  let at = from;
  for (const key of keys) {
    const step = edges.find((e) => e.from === at && e.key === key);
    if (!step) return null;
    at = step.to;
  }
  return at;
};

describe('Property 14 - every reported trap is independently witnessed', () => {
  // Mix random dense graphs with trap-shaped ones, and count traps so the property cannot be vacuous.
  let traps = 0;
  it(`replay reaches the ring and nothing leads out (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(fc.oneof(denseGraphArb, trapRingArb), (c) => {
        const found: Finding[] = core
          .classify(graphOf(c), c.start, c.goalNodes, c.nodes, false)
          .filter((f) => f.kind === 'trap');
        const tabEdges = c.edges.filter((e) => isTabKey(e.key));
        const firstTab = c.edges.find((e) => e.from === c.start && e.key === 'Tab')?.to ?? c.start;
        const topRing = [...reachable(tabEdges, firstTab)].filter((n) => reachable(tabEdges, n).has(firstTab));

        for (const f of found) {
          traps++;
          const landed = walk(c.edges, c.start, f.replay);
          expect(landed).not.toBeNull();
          expect(f.nodes).toContain(landed);

          const ring = new Set(f.nodes);
          const qualifies = (e: Edge): boolean =>
            e.key === 'Escape' ||
            ((e.key === 'Enter' || e.key === 'Space') &&
              ['button', 'link'].includes(c.nodes[e.from]?.focus.role ?? ''));
          const leaving = c.edges.filter((e) => ring.has(e.from) && !ring.has(e.to));
          expect(leaving.filter(qualifies)).toEqual([]);

          const closure = new Set<NodeId>();
          for (const n of ring) reachable(c.edges, n).forEach((m) => closure.add(m));
          for (const forbidden of [c.start, ...c.goalNodes, ...topRing]) {
            expect(closure.has(forbidden)).toBe(false);
          }

          if (f.container !== null) {
            for (const n of f.nodes) {
              const snap = c.nodes[n]?.focus;
              if (snap && !snap.isBody) expect(snap.inDialog).toBe(f.container);
            }
          }
        }
      }),
      run,
    );
    expect(traps).toBeGreaterThan(0);
  });
});

describe('Property 15 - shortestReplay is minimal and exact', () => {
  it(`matches an independent BFS, null exactly when unreachable (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(fc.oneof(randomGraphArb, denseGraphArb), fc.nat({ max: 7 }), fc.nat({ max: 8 }), (c, a, b) => {
        const from = `n${a % Object.keys(c.nodes).length}`;
        const to = b === 8 ? 'ghost' : `n${b % Object.keys(c.nodes).length}`; // 'ghost' is in no edge
        const g = graphOf(c);

        // Independent BFS by layers over the raw edge list.
        const dist = new Map<NodeId, number>([[from, 0]]);
        for (let frontier = [from]; frontier.length > 0;) {
          const next: NodeId[] = [];
          for (const at of frontier) {
            for (const e of c.edges) {
              if (e.from === at && !dist.has(e.to)) {
                dist.set(e.to, dist.get(at)! + 1);
                next.push(e.to);
              }
            }
          }
          frontier = next;
        }

        const keys = core.shortestReplay(g, from, to);
        if (!dist.has(to)) {
          expect(keys).toBeNull();
          return;
        }
        expect(keys).not.toBeNull();
        expect(keys!.length).toBe(dist.get(to));
        // Edges may repeat a (from, key) only if the generator allows it; ours are unique.
        expect(walk(c.edges, from, keys!)).toBe(to);
        if (from === to) expect(keys).toEqual([]);
      }),
      run,
    );
  });
});

describe('Property 16 - stateHash ignores key order and sees every field', () => {
  const fields = ['url', 'openDialogs', 'expanded', 'focusableHash'] as const;

  it(`is invariant to property insertion order (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(domSignatureArb, fc.shuffledSubarray([...fields], { minLength: 4 }), (sig, order) => {
        const shuffled = Object.fromEntries(order.map((f) => [f, sig[f]])) as unknown as DomSignature;
        expect(core.stateHash(shuffled)).toBe(core.stateHash(sig));
      }),
      run,
    );
  });

  it(`changes when exactly one field changes (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(domSignatureArb, fc.constantFrom(...fields), (sig, field) => {
        const changed: DomSignature =
          field === 'url' || field === 'focusableHash'
            ? { ...sig, [field]: `${sig[field]}x` }
            : { ...sig, [field]: [...sig[field], 'x'] };
        expect(core.stateHash(changed)).not.toBe(core.stateHash(sig));
      }),
      run,
    );
  });
});
