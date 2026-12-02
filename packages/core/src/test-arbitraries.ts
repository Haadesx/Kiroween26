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
      { from: 'outer', key: 'Tab', to: 'outer' },
      { from: 'outer', key: 'Enter', to: 't0' },
    ];
    const ring: NodeId[] = [];
    for (let i = 0; i < ringSize; i++) {
      const id = `t${i}`;
      ring.push(id);
      nodes[id] = { macro: 'm', focus: focus(id, dialog, 'textbox') };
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
      { from: 'outer', key: 'Tab', to: 'outer' },
      { from: 'outer', key: 'Enter', to: 'r0' },
    ];

    const ring: NodeId[] = [];
    for (let i = 0; i < ringSize; i++) {
      const id = `r${i}`;
      ring.push(id);
      nodes[id] = { macro: 'm', focus: focus(id, dialog, i === 0 ? 'textbox' : 'button') };
    }
    if (includeBody) {
      nodes.ringBody = { macro: 'm', focus: bodyFocus };
      ring.push('ringBody');
    }

    ring.forEach((id, i) => {
      const next = ring[(i + 1) % ring.length]!;
      edges.push({ from: id, key: 'Tab', to: next });
    });
    edges.push({ from: 'r0', key: 'Escape', to: 'exit' });

    return { nodes, edges, start: 'start', ring, dialog, hasBody: includeBody, goalNodes: new Set<NodeId>() };
  });

export interface PageRingCase {
  nodes: Trace['nodes'];
  edges: Edge[];
  start: NodeId;
  ring: NodeId[];
}

// A page ring (no dialog) with an observed Escape/Enter/Space exit to a dead end. The ring is not
// the top-level one, so only the qualifying-exit rule can keep it out of the trap verdict.
export const pageRingWithExitArb: fc.Arbitrary<PageRingCase> = fc
  .tuple(fc.integer({ min: 1, max: 3 }), fc.constantFrom<Key>('Escape', 'Enter', 'Space'))
  .map(([ringSize, exitKey]) => {
    const nodes: Trace['nodes'] = {
      start: { macro: 'P', focus: bodyFocus },
      p: { macro: 'P', focus: focus('Skip to cart', null, 'link') },
      exit: { macro: 'X', focus: bodyFocus },
    };
    const edges: Edge[] = [
      { from: 'start', key: 'Tab', to: 'p' },
      { from: 'p', key: 'Tab', to: 'start' },
      { from: 'p', key: 'Enter', to: 'q0' },
    ];
    const ring: NodeId[] = [];
    for (let i = 0; i < ringSize; i++) {
      const id = `q${i}`;
      ring.push(id);
      nodes[id] = { macro: 'Q', focus: focus(id, null, 'button') };
    }
    ring.forEach((id, i) => {
      const next = ring[(i + 1) % ring.length]!;
      edges.push({ from: id, key: 'Tab', to: next }, { from: next, key: 'Shift+Tab', to: id });
    });
    edges.push({ from: 'q0', key: exitKey, to: 'exit' });
    return { nodes, edges, start: 'start', ring };
  });

export interface StackedDialogCase {
  nodes: Trace['nodes'];
  edges: Edge[];
  start: NodeId;
  container: string;
  rings: NodeId[][];
}

// The same dialog recorded in 2-5 macro states: each is its own Tab ring, all share one container,
// and none has an exit. The audit must report one trap, not one per ring.
export const stackedDialogRingsArb: fc.Arbitrary<StackedDialogCase> = fc
  .tuple(fc.constantFrom('A', 'B', 'C'), fc.integer({ min: 2, max: 5 }))
  .map(([container, count]) => {
    const nodes: Trace['nodes'] = {
      start: { macro: 'P', focus: bodyFocus },
      p: { macro: 'P', focus: focus('Skip to cart', null, 'link') },
    };
    const edges: Edge[] = [
      { from: 'start', key: 'Tab', to: 'p' },
      { from: 'p', key: 'Tab', to: 'start' },
    ];
    const rings: NodeId[][] = [];
    for (let i = 0; i < count; i++) {
      const first = `d${i}a`;
      const second = `d${i}b`;
      nodes[first] = { macro: `D${i}`, focus: focus('Email', container, 'textbox') };
      nodes[second] = { macro: `D${i}`, focus: focus('Join', container, 'button') };
      rings.push([first, second]);
      edges.push(
        { from: 'p', key: 'Enter', to: first },
        { from: first, key: 'Tab', to: second },
        { from: second, key: 'Tab', to: first },
        { from: first, key: 'Shift+Tab', to: second },
        { from: second, key: 'Shift+Tab', to: first },
      );
    }
    return { nodes, edges, start: 'start', container, rings };
  });

// Same stacked dialog, but every ring has an observed Escape exit: equivalent rings must collapse to
// one intentional-loop, not one per macro state.
export const stackedLoopRingsArb: fc.Arbitrary<StackedDialogCase> = fc
  .tuple(fc.constantFrom('A', 'B', 'C'), fc.integer({ min: 2, max: 5 }))
  .map(([container, count]) => {
    const nodes: Trace['nodes'] = {
      start: { macro: 'P', focus: bodyFocus },
      p: { macro: 'P', focus: focus('Skip to cart', null, 'link') },
      exit: { macro: 'X', focus: bodyFocus },
    };
    const edges: Edge[] = [
      { from: 'start', key: 'Tab', to: 'p' },
      { from: 'p', key: 'Tab', to: 'start' },
    ];
    const rings: NodeId[][] = [];
    for (let i = 0; i < count; i++) {
      const first = `d${i}a`;
      const second = `d${i}b`;
      nodes[first] = { macro: `D${i}`, focus: focus('Email', container, 'textbox') };
      nodes[second] = { macro: `D${i}`, focus: focus('Join', container, 'button') };
      rings.push([first, second]);
      edges.push(
        { from: 'p', key: 'Enter', to: first },
        { from: first, key: 'Tab', to: second },
        { from: second, key: 'Tab', to: first },
        { from: first, key: 'Shift+Tab', to: second },
        { from: second, key: 'Shift+Tab', to: first },
        { from: first, key: 'Escape', to: 'exit' },
      );
    }
    return { nodes, edges, start: 'start', container, rings };
  });


