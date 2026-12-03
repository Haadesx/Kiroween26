import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { core } from './index.js';
import type { Edge, Key, NodeId, Predicate, PredicateContext, Trace } from './types.js';
import { RUNS, focus, predicateArb, predicateContextArb, randomGraphArb } from './test-arbitraries.js';

// G-65 (#123): direct tests for shortestReplay, scc and evaluate, the building blocks that the
// G-52 audit found covered only through classify or a single generated property (spec
// focus-graph-core, Requirement 17, Properties 17 and 18). Oracles here use the raw edge list and
// do not call replayPlan.ts or scc.ts.

const nodesOf = (ids: NodeId[]): Trace['nodes'] =>
  Object.fromEntries(ids.map((id) => [id, { macro: 'm', focus: focus(id) }]));

const tabRing = (ids: NodeId[]): Edge[] => ids.map((id, i) => ({ from: id, key: 'Tab', to: ids[(i + 1) % ids.length]! }));

/** BFS distance by layers over the edge list, plus the number of distinct shortest paths. */
const shortestPaths = (edges: Edge[], from: NodeId, to: NodeId): { dist: number; count: number } | null => {
  const dist = new Map<NodeId, number>([[from, 0]]);
  const count = new Map<NodeId, number>([[from, 1]]);
  for (let frontier = [from]; frontier.length > 0;) {
    const next: NodeId[] = [];
    for (const at of frontier) {
      for (const e of edges) {
        if (e.from !== at) continue;
        const d = dist.get(at)! + 1;
        if (!dist.has(e.to)) {
          dist.set(e.to, d);
          count.set(e.to, 0);
          next.push(e.to);
        }
        if (dist.get(e.to) === d) count.set(e.to, count.get(e.to)! + count.get(at)!);
      }
    }
    frontier = next;
  }
  return dist.has(to) ? { dist: dist.get(to)!, count: count.get(to)! } : null;
};

/** Follows `keys` from `from`; edges are unique per (from, key), so the walk is unambiguous. */
const walk = (edges: Edge[], from: NodeId, keys: Key[]): NodeId | null => {
  let at: NodeId | null = from;
  for (const key of keys) {
    const edge: Edge | undefined = edges.find((e) => e.from === at && e.key === key);
    at = edge ? edge.to : null;
    if (at === null) return null;
  }
  return at;
};

const graphWithPermutation = randomGraphArb.chain((c) =>
  fc.record({
    c: fc.constant(c),
    permuted: fc.shuffledSubarray(c.edges, { minLength: c.edges.length, maxLength: c.edges.length }),
    a: fc.nat({ max: 7 }),
    b: fc.nat({ max: 8 }),
  }),
);

describe('Property 17 - shortestReplay is repeatable, and edge order only breaks ties', () => {
  it(`gives equal results on repeat, and on a reordered edge array the same length and a shortest walk (${RUNS.numRuns} runs)`, () => {
    let unique = 0;
    let tied = 0;
    fc.assert(
      fc.property(graphWithPermutation, ({ c, permuted, a, b }) => {
        const size = Object.keys(c.nodes).length;
        const from = `n${a % size}`;
        const to = b === 8 ? 'ghost' : `n${b % size}`; // 'ghost' is in no edge
        const g = core.buildGraph(c.nodes, c.edges);
        const first = core.shortestReplay(g, from, to);
        expect(core.shortestReplay(g, from, to)).toEqual(first);

        const reordered = core.shortestReplay(core.buildGraph(c.nodes, permuted), from, to);
        const oracle = shortestPaths(c.edges, from, to);
        if (oracle === null) {
          expect(first).toBeNull();
          expect(reordered).toBeNull();
          return;
        }
        expect(first).not.toBeNull();
        expect(reordered).not.toBeNull();
        expect(first!).toHaveLength(oracle.dist);
        expect(reordered!).toHaveLength(oracle.dist);
        expect(walk(c.edges, from, reordered!)).toBe(to);
        if (oracle.count === 1) {
          unique++;
          expect(reordered).toEqual(first);
        } else {
          tied++;
        }
      }),
      RUNS,
    );
    // Both branches must actually run, or the property says nothing about one of them.
    expect(unique).toBeGreaterThan(0);
    expect(tied).toBeGreaterThan(0);
  });

  it('breaks a tie by adjacency input order, so reversing the edges flips the answer (Requirement 10.2)', () => {
    // a --Tab--> b --Tab--> d and a --Enter--> c --Tab--> d: two shortest replays of length 2.
    const nodes = nodesOf(['a', 'b', 'c', 'd']);
    const edges: Edge[] = [
      { from: 'a', key: 'Tab', to: 'b' },
      { from: 'a', key: 'Enter', to: 'c' },
      { from: 'b', key: 'Tab', to: 'd' },
      { from: 'c', key: 'Tab', to: 'd' },
    ];
    expect(core.shortestReplay(core.buildGraph(nodes, edges), 'a', 'd')).toEqual(['Tab', 'Tab']);
    expect(core.shortestReplay(core.buildGraph(nodes, [...edges].reverse()), 'a', 'd')).toEqual(['Enter', 'Tab']);
  });
});

describe('scc unit tests (Requirement 3, task 4.2)', () => {
  it('returns an 80-node Tab ring as one sorted component', () => {
    const ids = Array.from({ length: 80 }, (_, i) => `r${String(i).padStart(2, '0')}`);
    // Listed in reverse so a missing sort would show.
    const g = core.buildGraph(nodesOf([...ids].reverse()), tabRing([...ids].reverse()));
    expect(core.scc(g)).toEqual([ids]);
  });

  it('keeps two rings separate when only Escape leads back, once the graph is restricted to Tab keys', () => {
    // Ring a: a1 <-> a2. Ring b: b1 <-> b2. b1 --Tab--> a1 is one-way; a1 --Escape--> b1 closes the
    // loop only if Escape is counted.
    const nodes = nodesOf(['a1', 'a2', 'b1', 'b2']);
    const edges: Edge[] = [
      ...tabRing(['a1', 'a2']),
      ...tabRing(['b1', 'b2']),
      { from: 'b1', key: 'Tab', to: 'a1' },
      { from: 'a1', key: 'Escape', to: 'b1' },
    ];
    const tabOnly = edges.filter((e) => e.key === 'Tab' || e.key === 'Shift+Tab');
    expect(core.scc(core.buildGraph(nodes, tabOnly))).toEqual([
      ['a1', 'a2'],
      ['b1', 'b2'],
    ]);
    // Control: with the Escape edge counted, the two rings are one component.
    expect(core.scc(core.buildGraph(nodes, edges))).toEqual([['a1', 'a2', 'b1', 'b2']]);
  });

  it('puts a node that is on no cycle in a component of its own', () => {
    const nodes = nodesOf(['x', 'y', 'z']);
    const edges: Edge[] = [
      { from: 'x', key: 'Tab', to: 'y' },
      ...tabRing(['y', 'z']),
    ];
    expect(core.scc(core.buildGraph(nodes, edges))).toEqual([['y', 'z'], ['x']]);
  });
});

const ctx: PredicateContext = {
  url: 'http://localhost/cursed-checkout/',
  visibleText: 'Order placed',
  focus: focus('Checkout', null, 'button'),
};
const yes: Predicate = { type: 'textVisible', text: 'Order' };
const no: Predicate = { type: 'textVisible', text: 'nowhere' };
const invalid: Predicate = { type: 'urlMatches', pattern: '(unclosed' };

describe('evaluate unit tests (Requirement 9, task 6.2)', () => {
  it('treats an empty all as true and an empty any as false', () => {
    expect(core.evaluate({ type: 'all', of: [] }, ctx)).toBe(true);
    expect(core.evaluate({ type: 'any', of: [] }, ctx)).toBe(false);
  });

  it('matches focused only when both role and name are exactly equal', () => {
    expect(core.evaluate({ type: 'focused', role: 'button', name: 'Checkout' }, ctx)).toBe(true);
    expect(core.evaluate({ type: 'focused', role: 'link', name: 'Checkout' }, ctx)).toBe(false);
    expect(core.evaluate({ type: 'focused', role: 'button', name: 'checkout' }, ctx)).toBe(false);
    expect(core.evaluate({ type: 'focused', role: 'button', name: 'Check' }, ctx)).toBe(false);
  });

  it('throws a SyntaxError naming an invalid urlMatches pattern', () => {
    expect(() => core.evaluate(invalid, ctx)).toThrow(SyntaxError);
    expect(() => core.evaluate(invalid, ctx)).toThrow(/\(unclosed/);
  });

  it('throws for an invalid pattern nested in all or any when evaluation reaches it', () => {
    expect(() => core.evaluate({ type: 'all', of: [yes, invalid] }, ctx)).toThrow(SyntaxError);
    expect(() => core.evaluate({ type: 'any', of: [no, invalid] }, ctx)).toThrow(SyntaxError);
    expect(() => core.evaluate({ type: 'all', of: [yes, { type: 'any', of: [no, invalid] }] }, ctx)).toThrow(SyntaxError);
    // Not asserted: `all [no, invalid]` and `any [yes, invalid]` short-circuit and never compile the
    // pattern. Load-time checking of every pattern is the CLI's job (validatePredicate in
    // packages/cli/src/traces.ts); see Requirement 17.5 and the open question in design.md.
  });
});

describe('Property 18 - evaluate obeys the all/any laws', () => {
  const lists = fc.record({
    xs: fc.array(predicateArb, { maxLength: 3 }),
    ys: fc.array(predicateArb, { maxLength: 3 }),
    p: predicateArb,
    ctx: predicateContextArb,
  });

  it(`all and any ignore child order and distribute over concatenation (${RUNS.numRuns} runs)`, () => {
    fc.assert(
      fc.property(lists, ({ xs, ys, ctx }) => {
        const ev = (q: Predicate): boolean => core.evaluate(q, ctx);
        for (const type of ['all', 'any'] as const) {
          const joined = ev({ type, of: [...xs, ...ys] });
          expect(ev({ type, of: [...ys, ...xs] })).toBe(joined);
          expect(ev({ type, of: [...xs, ...ys].reverse() })).toBe(joined);
        }
        expect(ev({ type: 'all', of: [...xs, ...ys] })).toBe(ev({ type: 'all', of: xs }) && ev({ type: 'all', of: ys }));
        expect(ev({ type: 'any', of: [...xs, ...ys] })).toBe(ev({ type: 'any', of: xs }) || ev({ type: 'any', of: ys }));
      }),
      RUNS,
    );
  });

  it(`a one-child all or any equals its child, and the predicate is not mutated (${RUNS.numRuns} runs)`, () => {
    fc.assert(
      fc.property(lists, ({ xs, p, ctx }) => {
        expect(core.evaluate({ type: 'all', of: [p] }, ctx)).toBe(core.evaluate(p, ctx));
        expect(core.evaluate({ type: 'any', of: [p] }, ctx)).toBe(core.evaluate(p, ctx));
        const tree: Predicate = { type: 'any', of: [{ type: 'all', of: xs }, p] };
        const before = structuredClone(tree);
        core.evaluate(tree, ctx);
        expect(tree).toEqual(before);
      }),
      RUNS,
    );
  });
});
