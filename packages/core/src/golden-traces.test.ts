// Feature: focus-graph-core, Properties 22-23: the committed golden traces hold core's own verdicts,
// whatever the edge order (Requirement 19; G-78, #178, design open question 5)
//
// golden.yml checks AT1-AT3 on the recorded fields of fresh recordings, after merge, without core.
// The web app never re-classifies. This file re-runs core on the committed files on every PR, so a
// classifier change that alters a shipped verdict fails here first.
import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { core } from './index.js';
import type { Edge, Finding, NodeId, Trace } from './types.js';
import { RUNS } from './test-arbitraries.js';

const GOLDEN_IDS = ['cursed-checkout', 'haunted-settings', 'cursed-checkout-fixed'] as const;
type GoldenId = (typeof GOLDEN_IDS)[number];

/** Requirement 19.1: read and parse one committed golden; a missing file throws and fails the test. */
const load = (id: GoldenId): Trace =>
  JSON.parse(readFileSync(new URL(`../../../traces/golden/${id}.trace.json`, import.meta.url), 'utf8')) as Trace;

/** Every node a key sequence can end on from `from`, by a plain walk over the edge list. */
const walk = (edges: Edge[], from: NodeId, keys: readonly string[]): Set<NodeId> => {
  let at = new Set([from]);
  for (const key of keys) {
    const next = new Set<NodeId>();
    for (const e of edges) if (at.has(e.from) && e.key === key) next.add(e.to);
    at = next;
  }
  return at;
};

/** Findings a core test can compare: the explorer rewrites `focus-lost` (keyboard-explorer 11.5). */
const comparable = (findings: Finding[]): Finding[] => findings.filter((f) => f.kind !== 'focus-lost');

/**
 * Requirement 19.2: the trace records no start node, so take every node from which each recorded
 * replay is a shortest walk into its finding, and a `blocked` finding names it.
 */
function startCandidates(trace: Trace): NodeId[] {
  const graph = core.buildGraph(trace.nodes, trace.edges);
  return Object.keys(trace.nodes).filter((s) =>
    comparable(trace.findings).every((f) => {
      if (f.kind === 'blocked' && f.nodes[0] !== s) return false;
      return [...walk(trace.edges, s, f.replay)].some(
        (end) => f.nodes.includes(end) && core.shortestReplay(graph, s, end)?.length === f.replay.length,
      );
    }),
  );
}

/** Requirement 19.3: recorded `completed` nodes stand in for the goal set. */
function classifyGolden(trace: Trace, edges: Edge[] = trace.edges): { start: NodeId; findings: Finding[] } {
  const candidates = startCandidates(trace);
  expect(candidates, 'exactly one node satisfies the start rule (19.2)').toHaveLength(1);
  const start = candidates[0]!;
  const goals = new Set(trace.findings.filter((f) => f.kind === 'completed').flatMap((f) => f.nodes));
  const graph = core.buildGraph(trace.nodes, edges);
  return { start, findings: core.classify(graph, start, goals, trace.nodes, trace.stats.truncated) };
}

const pairs = (findings: Finding[]): string[] =>
  [...new Set(comparable(findings).map((f) => JSON.stringify([f.kind, f.container])))].sort();

const of = (findings: Finding[], kind: Finding['kind']): Finding[] => findings.filter((f) => f.kind === kind);

/** Requirement 19.8: what an edge reorder may not change (tied replays may change keys, 17.2). */
const shape = (findings: Finding[]): string[] =>
  comparable(findings)
    .map((f) => JSON.stringify([f.kind, [...f.nodes].sort(), f.container, f.replay.length]))
    .sort();

describe('Property 22: the committed goldens hold core\'s own verdicts', () => {
  for (const id of GOLDEN_IDS) {
    describe(id, () => {
      it('has exactly one start node consistent with every recorded replay (19.1, 19.2)', () => {
        const trace = load(id);
        expect(trace.schema).toBe('tabquest.trace/v1');
        expect(startCandidates(trace)).toHaveLength(1);
      });

      it('every recorded finding is one core returns, explanation included (19.3)', () => {
        const trace = load(id);
        const { findings } = classifyGolden(trace);
        expect(comparable(trace.findings).length).toBeGreaterThan(0);
        for (const recorded of comparable(trace.findings)) {
          const match = findings.find(
            (f) =>
              f.kind === recorded.kind &&
              f.container === recorded.container &&
              JSON.stringify(f.nodes) === JSON.stringify(recorded.nodes) &&
              JSON.stringify(f.replay) === JSON.stringify(recorded.replay),
          );
          expect(match, `core returns the recorded ${recorded.kind} ${JSON.stringify(recorded.nodes)}`).toBeDefined();
          expect(recorded.explanation.startsWith(match!.explanation)).toBe(true);
        }
      });

      it('core and the recording agree on the (kind, container) pairs (19.4)', () => {
        const trace = load(id);
        expect(pairs(classifyGolden(trace).findings)).toEqual(pairs(trace.findings));
      });
    });
  }

  it('AT1: cursed-checkout traps in Join the Coven within 15 keys and is blocked (19.5)', () => {
    const trace = load('cursed-checkout');
    const { findings } = classifyGolden(trace);
    expect(trace.stats.truncated).toBe(false);
    const traps = of(findings, 'trap');
    expect(traps.length).toBeGreaterThan(0);
    for (const trap of traps) expect(trap.container).toBe('Join the Coven');
    expect(Math.min(...traps.map((t) => t.replay.length))).toBeLessThanOrEqual(15);
    expect(of(findings, 'blocked')).toHaveLength(1);
    expect(of(findings, 'completed')).toHaveLength(0);
  });

  it('AT2: haunted-settings loops intentionally and completes, with no trap (19.6)', () => {
    const trace = load('haunted-settings');
    const { findings } = classifyGolden(trace);
    expect(trace.stats.truncated).toBe(false);
    expect(of(findings, 'trap')).toHaveLength(0);
    expect(of(findings, 'intentional-loop').length).toBeGreaterThan(0);
    expect(of(findings, 'completed')).toHaveLength(1);
  });

  it('AT3: cursed-checkout-fixed completes with no trap and no blocked (19.7)', () => {
    const trace = load('cursed-checkout-fixed');
    const { findings } = classifyGolden(trace);
    expect(trace.stats.truncated).toBe(false);
    expect(of(findings, 'trap')).toHaveLength(0);
    expect(of(findings, 'blocked')).toHaveLength(0);
    expect(of(findings, 'completed')).toHaveLength(1);
  });
});

describe('Property 23: golden verdicts do not depend on edge order (19.8)', () => {
  for (const id of GOLDEN_IDS) {
    it(id, () => {
      const trace = load(id);
      const expected = shape(classifyGolden(trace).findings);
      fc.assert(
        fc.property(
          fc.shuffledSubarray(trace.edges, { minLength: trace.edges.length, maxLength: trace.edges.length }),
          (edges) => {
            expect(shape(classifyGolden(trace, edges).findings)).toEqual(expected);
          },
        ),
        RUNS,
      );
    });
  }
});
