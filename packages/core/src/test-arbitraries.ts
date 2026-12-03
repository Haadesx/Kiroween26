import fc from 'fast-check';
import type {
  DomSignature,
  Edge,
  FocusSnapshot,
  Key,
  NodeId,
  Predicate,
  PredicateContext,
  Trace,
} from './types.js';

/** Every property runs at least this many cases (Requirement 13.1). */
export const NUM_RUNS = 200;

/** Seed used when `FC_SEED` is unset, the same default as the web suite (apps/web/src/trace/traceArbitrary.ts). */
export const DEFAULT_SEED = 20261204;

function seedFromEnv(): number {
  const raw = process.env.FC_SEED;
  if (raw === undefined || raw.trim() === '') return DEFAULT_SEED;
  const seed = Number(raw);
  // fast-check takes a 32-bit integer seed; reject anything else rather than silently reseeding.
  if (!Number.isInteger(seed) || seed < -0x80000000 || seed > 0xffffffff) {
    throw new Error(`FC_SEED must be a 32-bit integer, got "${raw}". Unset it to use the default seed ${DEFAULT_SEED}.`);
  }
  return seed;
}

/**
 * Seeded options for new core properties (G-65): 200 runs and a pinned seed, so two runs check the
 * same cases. Reproduce a failure with the seed fast-check prints (PowerShell:
 * `$env:FC_SEED=123; pnpm --filter @tabquest/core test`). The older suites use `NUM_RUNS` unseeded.
 */
export const RUNS = { numRuns: NUM_RUNS, seed: seedFromEnv() } as const;

export const keyArb: fc.Arbitrary<Key> = fc.constantFrom<Key>('Tab', 'Shift+Tab', 'Enter', 'Space', 'Escape');

const dialogArb = fc.constantFrom<string | null>(null, 'A', 'B');

export const focus = (name: string, inDialog: string | null = null, role: string | null = 'button'): FocusSnapshot => ({
  selector: `#${name}`,
  role,
  name,
  tag: 'button',
  inDialog,
  rect: null,
  visibleFocus: true,
  isBody: false,
});

export const bodyFocus: FocusSnapshot = {
  selector: 'body',
  role: null,
  name: '',
  tag: 'body',
  inDialog: null,
  rect: null,
  visibleFocus: true,
  isBody: true,
};

export const focusSnapshotArb: fc.Arbitrary<FocusSnapshot> = fc.record({
  selector: fc.string({ maxLength: 8 }),
  role: fc.constantFrom<string | null>('button', 'link', 'textbox', null),
  name: fc.string({ maxLength: 8 }),
  tag: fc.constantFrom('button', 'input', 'div', 'body'),
  inDialog: dialogArb,
  rect: fc.constant(null),
  visibleFocus: fc.boolean(),
  isBody: fc.boolean(),
});

export const domSignatureArb: fc.Arbitrary<DomSignature> = fc.record({
  url: fc.string({ maxLength: 12 }),
  openDialogs: fc.array(fc.string({ maxLength: 6 }), { maxLength: 3 }),
  expanded: fc.array(fc.string({ maxLength: 6 }), { maxLength: 3 }),
  focusableHash: fc.string({ maxLength: 8 }),
});

const leafPredicateArb: fc.Arbitrary<Predicate> = fc.oneof(
  fc.record({ type: fc.constant('textVisible' as const), text: fc.string({ maxLength: 6 }) }),
  fc.record({
    type: fc.constant('urlMatches' as const),
    pattern: fc.constantFrom('/cursed', '/confirmation', '^/a', 'settings$', '.*'),
  }),
  fc.record({
    type: fc.constant('focused' as const),
    role: fc.constantFrom('button', 'link', 'textbox'),
    name: fc.string({ maxLength: 6 }),
  }),
);

export const predicateArb: fc.Arbitrary<Predicate> = fc.oneof(
  leafPredicateArb,
  fc.record({ type: fc.constant('all' as const), of: fc.array(leafPredicateArb, { maxLength: 3 }) }),
  fc.record({ type: fc.constant('any' as const), of: fc.array(leafPredicateArb, { maxLength: 3 }) }),
);

export const predicateContextArb: fc.Arbitrary<PredicateContext> = fc.record({
  url: fc.constantFrom('/cursed-checkout/', '/confirmation', '/haunted-settings'),
  visibleText: fc.string({ maxLength: 12 }),
  focus: focusSnapshotArb,
});

export interface RandomGraph {
  nodes: Trace['nodes'];
  edges: Edge[];
  start: NodeId;
  goalNodes: Set<NodeId>;
}

export const nodeId = (i: number): NodeId => `n${i}`;

// A key press has one next focus position. Keeping one edge per (from, key) makes a replay key
// sequence an unambiguous walk, which property 4 relies on.
const uniqueByFromAndKey = (edges: Edge[]): Edge[] => {
  const seen = new Set<string>();
  return edges.filter((edge) => {
    const signature = `${edge.from}\u0000${edge.key}`;
    if (seen.has(signature)) return false;
    seen.add(signature);
    return true;
  });
};

export const randomGraphArb: fc.Arbitrary<RandomGraph> = fc.integer({ min: 1, max: 8 }).chain((size) =>
  fc
    .record({
      snapshots: fc.array(focusSnapshotArb, { minLength: size, maxLength: size }),
      rawEdges: fc.array(
        fc.tuple(fc.integer({ min: 0, max: size - 1 }), keyArb, fc.integer({ min: 0, max: size - 1 })),
        { maxLength: 24 },
      ),
      startIndex: fc.integer({ min: 0, max: size - 1 }),
      goalIndexes: fc.uniqueArray(fc.integer({ min: 0, max: size - 1 }), { maxLength: size }),
    })
    .map(({ snapshots, rawEdges, startIndex, goalIndexes }) => {
      const nodes: Trace['nodes'] = {};
      snapshots.forEach((snapshot, i) => {
        nodes[nodeId(i)] = { macro: i % 2 === 0 ? 'm' : 'm2', focus: snapshot };
      });
      return {
        nodes,
        edges: uniqueByFromAndKey(
          rawEdges.map(([from, key, to]) => ({ from: nodeId(from), key, to: nodeId(to) })),
        ),
        start: nodeId(startIndex),
        goalNodes: new Set(goalIndexes.map(nodeId)),
      };
    }),
);

/**
 * Dense, Tab-weighted random graphs where each node keeps its snapshot only sometimes, so the
 * node-ID fallback (11.3) is exercised inside real rings. Macros alternate, so a `<body>` snapshot
 * reached across macros gives `focus-lost`. Goals are optional, which gives both `completed` and
 * `blocked`, and a start with no edges gives a reachable count of one. Shared by Properties 19 and 20.
 */
export const sparseSnapshotGraphArb: fc.Arbitrary<RandomGraph> = fc.integer({ min: 1, max: 7 }).chain((size) => {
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

export interface RingCase {
  nodes: Trace['nodes'];
  edges: Edge[];
  start: NodeId;
  ring: NodeId[];
  dialog: string;
  hasBody: boolean;
  goalNodes: Set<NodeId>;
}

// A reachable dialog ring with no exit at all: start -> top-level ring -> Enter into a Tab cycle.
export const trapRingArb: fc.Arbitrary<RingCase> = fc
  .tuple(fc.constantFrom('A', 'B', 'C'), fc.integer({ min: 2, max: 4 }))
  .map(([dialog, ringSize]) => {
    const nodes: Trace['nodes'] = {
      start: { macro: 'm', focus: bodyFocus },
      outer: { macro: 'm', focus: focus('outer') },
    };
    const edges: Edge[] = [
      { from: 'start', key: 'Tab', to: 'outer' },
      { from: 'outer', key: 'Tab', to: 'start' },
      { from: 'outer', key: 'Enter', to: 't0' },
    ];
    const ring: NodeId[] = [];
    for (let i = 0; i < ringSize; i++) {
      const id = `t${i}`;
      ring.push(id);
      nodes[id] = { macro: 'modal', focus: focus(id, dialog, 'textbox') };
    }
    ring.forEach((id, i) => {
      edges.push({ from: id, key: 'Tab', to: ring[(i + 1) % ring.length]! });
    });
    return { nodes, edges, start: 'start', ring, dialog, hasBody: false, goalNodes: new Set<NodeId>() };
  });


// Skeleton: start -> outer ring (top-level) -> Enter into a dialog ring whose every non-body node
// shares `dialog` and whose r0 has an Escape edge out. Optionally a <body> vertex joins the ring,
// mirroring the real Chromium observation in issue #15.
export const escapableRingArb: fc.Arbitrary<RingCase> = fc
  .tuple(fc.constantFrom('A', 'B'), fc.integer({ min: 2, max: 4 }), fc.boolean())
  .map(([dialog, ringSize, includeBody]) => {
    const nodes: Trace['nodes'] = {
      start: { macro: 'm', focus: bodyFocus },
      outer: { macro: 'm', focus: focus('outer') },
      exit: { macro: 'm', focus: focus('exit') },
    };
    const edges: Edge[] = [
      { from: 'start', key: 'Tab', to: 'outer' },
      { from: 'outer', key: 'Tab', to: 'start' },
      { from: 'outer', key: 'Enter', to: 'r0' },
    ];

    const ring: NodeId[] = [];
    for (let i = 0; i < ringSize; i++) {
      const id = `r${i}`;
      ring.push(id);
      nodes[id] = { macro: 'modal', focus: focus(id, dialog, i === 0 ? 'textbox' : 'button') };
    }
    if (includeBody) {
      nodes.ringBody = { macro: 'modal', focus: bodyFocus };
      ring.push('ringBody');
    }

    ring.forEach((id, i) => {
      const next = ring[(i + 1) % ring.length]!;
      edges.push({ from: id, key: 'Tab', to: next });
    });
    edges.push({ from: 'r0', key: 'Escape', to: 'exit' }, { from: 'exit', key: 'Tab', to: 'start' });

    return { nodes, edges, start: 'start', ring, dialog, hasBody: includeBody, goalNodes: new Set<NodeId>() };
  });
