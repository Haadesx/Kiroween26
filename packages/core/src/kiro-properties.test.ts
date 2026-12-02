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

// Kiro-authored property suite (spec focus-graph-core, Requirement 16, Properties 11-16). The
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

// Recovery positions, per the GOAL.md trap Decision (#108): a reachable goal, or an observed
// page-level Tab boundary, i.e. a <body> vertex reached by Tab/Shift+Tab from a reachable control
// that is not <body> and not inside a dialog. Written here, independently of classify.ts.
const recoveryTargets = (c: Pick<RandomGraph, 'nodes' | 'edges' | 'start' | 'goalNodes'>): Set<NodeId> => {
  const fromStart = reachable(c.edges, c.start);
  const targets = new Set([...c.goalNodes].filter((g) => fromStart.has(g)));
  for (const e of c.edges) {
    const source = c.nodes[e.from]?.focus;
    if (!isTabKey(e.key) || !fromStart.has(e.from) || !source || source.isBody || source.inDialog !== null) continue;
    if (c.nodes[e.to]?.focus.isBody) targets.add(e.to);
  }
  return targets;
};

// One dialog ring with one exit edge. `dest` says where that edge goes:
// - 'page': an out-of-modal control whose Tab reaches body (a page-level boundary)
// - 'goal': a goal control outside the dialog, on a page with no observed Tab boundary
// - 'deadEnd': a control with no outgoing edge
// - 'blurBack': body, whose only Tab leads back into the ring (Escape that only blurs)
// Expected: the ring is a trap exactly when the destination cannot recover ('deadEnd',
// 'blurBack'), and an intentional-loop exactly when it can and the exit edge qualifies
// (Escape from any role, Enter/Space from a button or link).
type ExitDest = 'page' | 'goal' | 'deadEnd' | 'blurBack';
const exitRingArb = fc
  .record({
    dialog: fc.constantFrom('A', 'B'),
    size: fc.integer({ min: 2, max: 5 }),
    withBody: fc.boolean(),
    exitKey: fc.constantFrom<Key>('Escape', 'Enter', 'Space'),
    exitFrom: fc.nat({ max: 4 }),
    exitRole: fc.constantFrom('button', 'link', 'textbox'),
    dest: fc.constantFrom<ExitDest>('page', 'goal', 'deadEnd', 'blurBack'),
  })
  .map((p) => {
    const ring: NodeId[] = Array.from({ length: p.size }, (_, i) => `r${i}`);
    const nodes: Trace['nodes'] = {
      start: { macro: 'm', focus: bodyFocus },
      outer: { macro: 'm', focus: focus('outer') },
      prize: { macro: 'm3', focus: focus('prize') },
      after: { macro: 'm2', focus: focus('after') },
      blurred: { macro: 'm', focus: bodyFocus },
    };
    const exitNode = ring[p.exitFrom % p.size]!;
    ring.forEach((id) => {
      nodes[id] = { macro: 'm', focus: focus(id, p.dialog, id === exitNode ? p.exitRole : 'textbox') };
    });
    if (p.withBody) {
      nodes.ringBody = { macro: 'm', focus: bodyFocus };
      ring.push('ringBody');
    }
    const to = { page: 'outer', goal: 'prize', deadEnd: 'after', blurBack: 'blurred' }[p.dest];
    const edges: Edge[] = [
      { from: 'start', key: 'Tab', to: 'outer' },
      // Without this edge the page has no observed Tab boundary, so only the goal can recover.
      ...(p.dest === 'goal' ? [] : [{ from: 'outer', key: 'Tab', to: 'start' } as Edge]),
      { from: 'outer', key: 'Enter', to: 'r0' },
      ...ring.map((id, i): Edge => ({ from: id, key: 'Tab', to: ring[(i + 1) % ring.length]! })),
      { from: exitNode, key: p.exitKey, to },
      { from: 'blurred', key: 'Tab', to: 'r0' },
    ];
    const recovers = p.dest === 'page' || p.dest === 'goal';
    const qualifies = p.exitKey === 'Escape' || p.exitRole !== 'textbox';
    const goals = new Set<NodeId>(p.dest === 'goal' ? ['prize'] : []);
    return { nodes, edges, ring, goals, recovers, qualifies, dest: p.dest };
  });

describe('Property 12 - recovery decides the trap, a qualifying exit only labels the loop', () => {
  it(`trap iff the exit cannot reach page-level focus or the goal; intentional-loop iff it can and qualifies (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(exitRingArb, (c) => {
        const findings = core.classify(graphOf(c), 'start', c.goals, c.nodes, false);
        const trapsOnRing = findings.filter((f) => f.kind === 'trap' && f.nodes.includes('r0'));
        const loops = findings.filter((f) => f.kind === 'intentional-loop' && f.nodes.includes('r0'));
        expect(trapsOnRing.length).toBe(c.recovers ? 0 : 1);
        expect(loops.length).toBe(c.recovers && c.qualifies ? 1 : 0);
        if (!c.recovers) expect(trapsOnRing[0]!.container).toBe(c.nodes.r0!.focus.inDialog);
      }),
      run,
    );
  });

  it(`still holds for the shared escapable ring generator (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(escapableRingArb, (c) => {
        const findings = core.classify(graphOf(c), c.start, c.goalNodes, c.nodes, false);
        expect(findings.some((f) => f.kind === 'trap')).toBe(false);
        expect(findings.some((f) => f.kind === 'intentional-loop')).toBe(true);
      }),
      run,
    );
  });

  it(`a qualifying exit into a dead end no longer saves a ring (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(trapRingArb, fc.constantFrom<Key>('Escape', 'Enter', 'Space'), (c, key) => {
        const nodes = {
          ...c.nodes,
          t0: { ...c.nodes.t0!, focus: { ...c.nodes.t0!.focus, role: 'button' } },
          deadEnd: { macro: 'm2', focus: focus('deadEnd') },
        };
        const edges: Edge[] = [...c.edges, { from: 't0', key, to: 'deadEnd' }];
        const kinds = core
          .classify(core.buildGraph(nodes, edges), c.start, c.goalNodes, nodes, false)
          .map((f) => f.kind);
        expect(kinds).toContain('trap');
        expect(kinds).not.toContain('intentional-loop');
      }),
      run,
    );
  });

  // Re-entry case (Codex, #115 @ fde226d): the qualifying exit only blurs, and the blurred body's Tab
  // re-enters the ring. A different, non-qualifying edge (Enter on a textbox) is the real way out.
  // The ring recovers, so no trap, but the named exit only recovers by going back through the ring,
  // so no intentional-loop either.
  const reentryArb = fc
    .record({
      dialog: fc.constantFrom('A', 'B'),
      size: fc.integer({ min: 2, max: 5 }),
      exitAt: fc.nat({ max: 4 }),
      exit: fc.constantFrom<[Key, string]>(
        ['Escape', 'textbox'],
        ['Escape', 'button'],
        ['Enter', 'button'],
        ['Space', 'link'],
      ),
    })
    .map((p) => {
      const ring: NodeId[] = Array.from({ length: p.size }, (_, i) => `r${i}`);
      const exitIdx = p.exitAt % p.size;
      const otherIdx = (exitIdx + 1) % p.size; // size >= 2, so a different ring node
      const nodes: Trace['nodes'] = {
        start: { macro: 'm', focus: bodyFocus },
        outer: { macro: 'm', focus: focus('outer') },
        blurred: { macro: 'm', focus: bodyFocus },
      };
      ring.forEach((id, i) => {
        nodes[id] = { macro: 'm', focus: focus(id, p.dialog, i === exitIdx ? p.exit[1] : 'textbox') };
      });
      const edges: Edge[] = [
        { from: 'start', key: 'Tab', to: 'outer' },
        { from: 'outer', key: 'Tab', to: 'start' }, // observed page-level boundary
        { from: 'outer', key: 'Space', to: 'r0' },
        ...ring.map((id, i): Edge => ({ from: id, key: 'Tab', to: ring[(i + 1) % ring.length]! })),
        { from: ring[exitIdx]!, key: p.exit[0], to: 'blurred' },
        { from: 'blurred', key: 'Tab', to: 'r0' },
        { from: ring[otherIdx]!, key: 'Enter', to: 'outer' }, // non-qualifying: Enter on a textbox
      ];
      return { nodes, edges };
    });

  it(`a qualifying exit that recovers only by re-entering the ring labels nothing (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(reentryArb, (c) => {
        const kinds = core
          .classify(core.buildGraph(c.nodes, c.edges), 'start', new Set(), c.nodes, false)
          .filter((f) => f.nodes.includes('r0'))
          .map((f) => f.kind);
        expect(kinds).not.toContain('trap');
        expect(kinds).not.toContain('intentional-loop');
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

describe('Property 14 - traps are exactly the reachable rings with no route to recovery', () => {
  // Mix random dense graphs with trap-shaped ones, and count traps so the property cannot be vacuous.
  let traps = 0;
  it(`every trap is witnessed and every unrecoverable ring is reported (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(fc.oneof(denseGraphArb, trapRingArb), (c) => {
        const found: Finding[] = core
          .classify(graphOf(c), c.start, c.goalNodes, c.nodes, false)
          .filter((f) => f.kind === 'trap');
        const recovery = recoveryTargets(c);
        const recovers = (n: NodeId): boolean => [...reachable(c.edges, n)].some((m) => recovery.has(m));

        // Soundness: each reported trap is reachable by its replay and has no all-key route to
        // recovery. No exemption for start, the first Tab or the initial ring (Decision, #108).
        for (const f of found) {
          traps++;
          const landed = walk(c.edges, c.start, f.replay);
          expect(landed).not.toBeNull();
          expect(f.nodes).toContain(landed);
          for (const n of f.nodes) expect(recovers(n)).toBe(false);
          if (f.container !== null) {
            for (const n of f.nodes) {
              const snap = c.nodes[n]?.focus;
              if (snap && !snap.isBody) expect(snap.inDialog).toBe(f.container);
            }
          }
        }

        // Completeness: every reachable Tab/Shift+Tab ring with an internal Tab edge and at least
        // one non-body control, from which no key reaches recovery, is reported as a trap.
        const tabEdges = c.edges.filter((e) => isTabKey(e.key));
        const fromStart = reachable(c.edges, c.start);
        const reported = new Set(found.map((f) => JSON.stringify([...f.nodes].sort())));
        expect(reported.size).toBe(found.length); // no ring reported twice
        const expectedTraps = new Set<string>();
        const done = new Set<NodeId>();
        for (const n of fromStart) {
          if (done.has(n)) continue;
          const ring = [...reachable(tabEdges, n)].filter((m) => reachable(tabEdges, m).has(n)).sort();
          ring.forEach((m) => done.add(m));
          const inRing = new Set(ring);
          const hasCycle = tabEdges.some((e) => inRing.has(e.from) && inRing.has(e.to));
          const hasControl = ring.some((m) => !c.nodes[m]?.focus.isBody);
          if (hasCycle && hasControl && !recovers(n)) expectedTraps.add(JSON.stringify(ring));
        }
        // Both directions (Codex, #115 @ fde226d): a trap on an acyclic control or a recoverable
        // ring must fail here, not only a missing trap.
        expect([...reported].sort()).toEqual([...expectedTraps].sort());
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
