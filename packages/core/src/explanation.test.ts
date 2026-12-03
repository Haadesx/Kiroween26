// Feature: focus-graph-core, Property 19: Every explanation is a sentence that names what it claims
// (Requirements 7.1, 11.1-11.3, 11.5, 11.6; G-68, #161, #123 open question 3)
import fc from 'fast-check';
import { afterAll, describe, expect, it } from 'vitest';
import { core } from './index.js';
import type { Edge, Finding, Key, NodeId, Trace } from './types.js';
import { RUNS, escapableRingArb, focusSnapshotArb, keyArb, trapRingArb } from './test-arbitraries.js';

/** Requirement 11.6: colour/shape words, matched case-insensitively as whole words. */
const COLOUR_SHAPE_WORDS = [
  'red', 'green', 'blue', 'yellow', 'orange', 'purple', 'violet', 'pink', 'gold', 'golden', 'black',
  'white', 'grey', 'gray', 'colour', 'color', 'coloured', 'colored', 'circle', 'square', 'triangle',
  'diamond', 'shape', 'dot', 'glow', 'highlighted',
];
const COLOUR_SHAPE = new RegExp(`\\b(${COLOUR_SHAPE_WORDS.join('|')})\\b`, 'i');

const KINDS: Finding['kind'][] = ['trap', 'intentional-loop', 'completed', 'blocked', 'focus-lost'];

/** Requirement 11.1 / 11.3, written from the spec: name and role from the snapshot, else the node ID. */
const expectedLabel = (nodes: Trace['nodes'], id: NodeId): string => {
  const focus = nodes[id]?.focus;
  return focus ? `'${focus.name || focus.tag}' ${focus.role ?? focus.tag}` : id;
};

/** Nodes reachable from `start` over every key, by a plain walk over the edge list. */
const reachableFrom = (edges: Edge[], start: NodeId): Set<NodeId> => {
  const seen = new Set<NodeId>([start]);
  for (const at of seen) for (const e of edges) if (e.from === at) seen.add(e.to);
  return seen;
};

interface Case {
  nodes: Trace['nodes'];
  edges: Edge[];
  start: NodeId;
  goalNodes: Set<NodeId>;
  truncated: boolean;
}

/**
 * Dense, Tab-weighted random graphs where each node keeps its snapshot only sometimes, so the
 * node-ID fallback (11.3) is exercised inside real rings. Macros alternate, so a `<body>` snapshot
 * reached across macros gives `focus-lost`. Goals are optional, which gives both `completed` and
 * `blocked`, and a start with no edges gives a reachable count of one.
 */
const sparseSnapshotGraphArb: fc.Arbitrary<Omit<Case, 'truncated'>> = fc.integer({ min: 1, max: 7 }).chain((size) => {
  const idx = fc.integer({ min: 0, max: size - 1 });
  const key = fc.oneof(
    { weight: 5, arbitrary: fc.constantFrom<Key>('Tab', 'Shift+Tab') },
    { weight: 1, arbitrary: keyArb },
  );
  return fc
    .record({
      snapshots: fc.array(fc.option(focusSnapshotArb, { freq: 3 }), { minLength: size, maxLength: size }),
      edges: fc.array(fc.tuple(idx, key, idx), { maxLength: 3 * size }),
      start: idx,
      goals: fc.uniqueArray(idx, { maxLength: 2 }),
    })
    .map(({ snapshots, edges, start, goals }) => {
      const nodes: Trace['nodes'] = {};
      snapshots.forEach((focus, i) => {
        if (focus) nodes[`n${i}`] = { macro: i % 2 === 0 ? 'm' : 'm2', focus };
      });
      return {
        nodes,
        edges: edges.map(([from, k, to]) => ({ from: `n${from}`, key: k, to: `n${to}` })),
        start: `n${start}`,
        goalNodes: new Set(goals.map((g) => `n${g}`)),
      };
    });
});

const ringArb: fc.Arbitrary<Omit<Case, 'truncated'>> = fc
  .oneof(trapRingArb, escapableRingArb)
  .map(({ nodes, edges, start, goalNodes }) => ({ nodes, edges, start, goalNodes }));

const caseArb: fc.Arbitrary<Case> = fc
  .tuple(fc.oneof({ weight: 3, arbitrary: sparseSnapshotGraphArb }, { weight: 1, arbitrary: ringArb }), fc.boolean())
  .map(([graph, truncated]) => ({ ...graph, truncated }));

const seen = new Map<Finding['kind'], number>(KINDS.map((kind) => [kind, 0]));
let trapsWithFallback = 0;
let singularCounts = 0;

function checkExplanation(c: Case, f: Finding): void {
  const text = f.explanation;
  const ids = new Set<NodeId>([...Object.keys(c.nodes), ...c.edges.flatMap((e) => [e.from, e.to]), c.start]);

  // (a) a sentence, (b) never a bare node ID.
  expect(text.trim().length).toBeGreaterThan(0);
  expect(text).toMatch(/^[A-Z]/);
  expect(text.endsWith('.')).toBe(true);
  expect(ids.has(text)).toBe(false);

  // (c) no colour/shape word outside the quoted page names (accessible names and dialog names).
  let own = text;
  const quoted = [...ids].map((id) => expectedLabel(c.nodes, id)).sort((a, b) => b.length - a.length);
  for (const label of quoted) own = own.split(label).join(' ');
  if (f.container !== null) own = own.split(`'${f.container}'`).join(' ');
  expect(own).not.toMatch(COLOUR_SHAPE);

  // No count of one with a plural noun (11.5); "control(s)" is accepted at every count.
  expect(text).not.toMatch(/\b1 (key presses|reachable focus positions)\b/);

  switch (f.kind) {
    case 'trap': {
      // (d) every ring node named in component order, by label or by node ID when it has no snapshot.
      expect(text).toContain(`(${f.nodes.map((id) => expectedLabel(c.nodes, id)).join(', ')})`);
      expect(text).toContain(`${f.nodes.length} control(s)`);
      if (f.container !== null) expect(text).toContain(`in dialog '${f.container}'`);
      if (f.nodes.some((id) => c.nodes[id] === undefined)) trapsWithFallback++;
      break;
    }
    case 'intentional-loop': {
      // (e) the dialog, and the exit key on a ring control named by its label.
      expect(f.container).not.toBeNull();
      expect(text).toContain(`dialog '${f.container}'`);
      const namesExit = f.nodes.some((id) =>
        (['Escape', 'Enter', 'Space'] as const).some((k) => text.includes(`${k} on ${expectedLabel(c.nodes, id)} gives`)),
      );
      expect(namesExit).toBe(true);
      break;
    }
    case 'completed': {
      // (f) exact text with number agreement (7.1, 11.5).
      const n = f.replay.length;
      expect(text).toBe(`Task completed keyboard-only in ${n} key ${n === 1 ? 'press' : 'presses'}.`);
      if (n === 1) singularCounts++;
      break;
    }
    case 'blocked': {
      const n = reachableFrom(c.edges, c.start).size;
      expect(text.startsWith(
        `The goal was never reached with the tested keys (${n} reachable focus ${n === 1 ? 'position' : 'positions'}).`,
      )).toBe(true);
      if (n === 1) singularCounts++;
      break;
    }
    case 'focus-lost':
      break;
  }
}

describe('Property 19 (focus-graph-core Requirement 11): explanations are sentences that name what they claim', () => {
  afterAll(() => {
    // Non-vacuity: every kind, the 11.3 fallback inside a trap, and both singular counts occurred.
    for (const kind of KINDS) expect(seen.get(kind), `no '${kind}' finding was generated`).toBeGreaterThan(0);
    expect(trapsWithFallback, 'no trap named a node without a snapshot').toBeGreaterThan(0);
    expect(singularCounts, 'no explanation stated a count of one').toBeGreaterThan(0);
  });

  it('holds for every finding of random, sparse-snapshot and ring graphs, truncated or not', () => {
    fc.assert(
      fc.property(caseArb, (c) => {
        const g = core.buildGraph(c.nodes, c.edges);
        const findings = core.classify(g, c.start, c.goalNodes, c.nodes, c.truncated);
        for (const f of findings) {
          seen.set(f.kind, (seen.get(f.kind) ?? 0) + 1);
          checkExplanation(c, f);
        }
      }),
      RUNS,
    );
  });

  it('a graph with no snapshots at all is explained by node IDs and does not throw (11.3)', () => {
    const edges: Edge[] = [
      { from: 'a', key: 'Tab', to: 'b' },
      { from: 'b', key: 'Tab', to: 'a' },
    ];
    const findings = core.classify(core.buildGraph({}, edges), 'a', new Set(), {}, false);
    expect(findings.map((f) => f.explanation)).toEqual([
      'Keyboard trap: focus cycles through 2 control(s) (a, b). The tested keys offer no route to page-level focus or the goal.',
      'The goal was never reached with the tested keys (2 reachable focus positions).',
    ]);
  });

  it('says "1 key press" and "1 reachable focus position" for counts of one (11.5)', () => {
    const focus = { selector: '#go', role: 'button', name: 'Go', tag: 'button', inDialog: null, rect: null, visibleFocus: true, isBody: false };
    const nodes: Trace['nodes'] = { s: { macro: 'm', focus: { ...focus, selector: '#s', name: 'Start' } }, go: { macro: 'm', focus } };
    const one = core.classify(core.buildGraph(nodes, [{ from: 's', key: 'Tab', to: 'go' }]), 's', new Set(['go']), nodes, false);
    expect(one.map((f) => f.explanation)).toEqual(['Task completed keyboard-only in 1 key press.']);
    const alone = core.classify(core.buildGraph(nodes, []), 's', new Set(['go']), nodes, false);
    expect(alone.map((f) => f.explanation)).toEqual(['The goal was never reached with the tested keys (1 reachable focus position).']);
  });
});
