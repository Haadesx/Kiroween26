import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { kiroCore } from './core.js';
import { stubCore } from './stub.js';
import {
  NUM_RUNS,
  domSignatureArb,
  predicateArb,
  predicateContextArb,
  randomGraphArb,
} from './test-arbitraries.js';
import type { DomSignature, Edge, FocusSnapshot, NodeId, Predicate, PredicateContext, Trace } from './types.js';

const focus = (name: string, inDialog: string | null = null, role = 'button'): FocusSnapshot => ({
  selector: `#${name}`,
  role,
  name,
  tag: 'button',
  inDialog,
  rect: null,
  visibleFocus: true,
  isBody: false,
});

const body: FocusSnapshot = { ...focus(''), selector: 'body', role: null, tag: 'body', isBody: true };

const nodes = (spec: Record<string, FocusSnapshot>, macro = 'm'): Trace['nodes'] =>
  Object.fromEntries(Object.entries(spec).map(([id, snapshot]) => [id, { macro, focus: snapshot }]));

interface Scenario {
  name: string;
  sig: DomSignature;
  nodes: Trace['nodes'];
  edges: Edge[];
  start: NodeId;
  goals: Set<NodeId>;
  truncated: boolean;
  predicate: Predicate;
  context: PredicateContext;
}

const page: Edge[] = [
  { from: 'a', key: 'Tab', to: 'b' },
  { from: 'b', key: 'Tab', to: 'a' },
  { from: 'b', key: 'Enter', to: 'd1' },
  { from: 'd1', key: 'Tab', to: 'd2' },
  { from: 'd2', key: 'Tab', to: 'd1' },
];

const sig: DomSignature = { url: '/x', openDialogs: [], expanded: [], focusableHash: 'h' };
const predicate: Predicate = {
  type: 'all',
  of: [
    { type: 'textVisible', text: 'Order placed' },
    { type: 'urlMatches', pattern: 'confirm' },
  ],
};
const context: PredicateContext = { url: '/confirmation', visibleText: 'Order placed!', focus: focus('x') };

// Every scenario in stub.test.ts, as data, so the same inputs reach both implementations.
const scenarios: Scenario[] = [
  {
    name: 'dialog with no exit is a trap',
    sig,
    nodes: nodes({ a: focus('a'), b: focus('b'), d1: focus('Email', 'Join the Coven', 'textbox'), d2: focus('Join', 'Join the Coven') }),
    edges: page,
    start: 'a',
    goals: new Set(),
    truncated: false,
    predicate,
    context,
  },
  {
    name: 'escapable dialog loop is intentional',
    sig,
    nodes: nodes({ a: focus('a'), b: focus('b'), d1: focus('Name', 'Settings', 'textbox'), d2: focus('Save', 'Settings') }),
    edges: [...page, { from: 'd1', key: 'Escape', to: 'b' }],
    start: 'a',
    goals: new Set(),
    truncated: false,
    predicate,
    context,
  },
  {
    name: 'truncated graph never asserts a trap',
    sig,
    nodes: nodes({ a: focus('a'), b: focus('b'), d1: focus('Email', 'Join the Coven', 'textbox'), d2: focus('Join', 'Join the Coven') }),
    edges: page,
    start: 'a',
    goals: new Set(),
    truncated: true,
    predicate,
    context,
  },
  {
    name: 'observed Escape to a dead-end macro is intentional',
    sig,
    nodes: nodes({ a: focus('a'), b: focus('b'), d1: focus('Email', 'Coven', 'textbox'), d2: focus('Join', 'Coven'), x: focus('x') }),
    edges: [...page, { from: 'd1', key: 'Escape', to: 'x' }],
    start: 'a',
    goals: new Set(),
    truncated: false,
    predicate,
    context,
  },
  {
    name: 'native dialog ring through body is intentional',
    sig,
    nodes: nodes({ a: focus('a'), b: focus('Change familiar'), d1: focus('Confirm', 'Familiar'), d2: focus('Cancel', 'Familiar'), body }),
    edges: [
      { from: 'a', key: 'Tab', to: 'b' },
      { from: 'b', key: 'Tab', to: 'a' },
      { from: 'b', key: 'Enter', to: 'd1' },
      { from: 'd1', key: 'Tab', to: 'd2' },
      { from: 'd2', key: 'Tab', to: 'body' },
      { from: 'body', key: 'Tab', to: 'd1' },
      { from: 'd2', key: 'Shift+Tab', to: 'd1' },
      { from: 'd1', key: 'Escape', to: 'b' },
    ],
    start: 'a',
    goals: new Set(),
    truncated: false,
    predicate,
    context,
  },
  {
    name: 'completed carries the shortest replay',
    sig,
    nodes: nodes({ a: focus('a'), b: focus('b'), d1: focus('d1'), d2: focus('d2') }),
    edges: page,
    start: 'a',
    goals: new Set(['d2']),
    truncated: false,
    predicate,
    context,
  },
  {
    name: 'hash and predicate scenario',
    sig,
    nodes: nodes({ a: focus('a'), b: focus('b') }),
    edges: [{ from: 'a', key: 'Tab', to: 'b' }],
    start: 'a',
    goals: new Set(['b']),
    truncated: false,
    predicate,
    context,
  },
];

describe('parity with stub', () => {
  it.each(scenarios.map((scenario) => [scenario.name, scenario] as const))('%s', (_name, scenario) => {
    const kiroGraph = kiroCore.buildGraph(scenario.nodes, scenario.edges);
    const stubGraph = stubCore.buildGraph(scenario.nodes, scenario.edges);

    expect(kiroGraph).toEqual(stubGraph);
    expect(kiroCore.stateHash(scenario.sig)).toBe(stubCore.stateHash(scenario.sig));
    expect(kiroCore.scc(kiroGraph)).toEqual(stubCore.scc(stubGraph));
    expect(kiroCore.evaluate(scenario.predicate, scenario.context)).toBe(
      stubCore.evaluate(scenario.predicate, scenario.context),
    );
    expect(kiroCore.classify(kiroGraph, scenario.start, scenario.goals, scenario.nodes, scenario.truncated)).toEqual(
      stubCore.classify(stubGraph, scenario.start, scenario.goals, scenario.nodes, scenario.truncated),
    );
    for (const target of kiroGraph.nodes) {
      expect(kiroCore.shortestReplay(kiroGraph, scenario.start, target)).toEqual(
        stubCore.shortestReplay(stubGraph, scenario.start, target),
      );
    }
  });

  it(`random graphs agree on all six functions (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(randomGraphArb, domSignatureArb, predicateArb, predicateContextArb, (random, signature, pred, ctx) => {
        const kiroGraph = kiroCore.buildGraph(random.nodes, random.edges);
        const stubGraph = stubCore.buildGraph(random.nodes, random.edges);

        expect(kiroGraph).toEqual(stubGraph);
        expect(kiroCore.stateHash(signature)).toBe(stubCore.stateHash(signature));
        expect(kiroCore.scc(kiroGraph)).toEqual(stubCore.scc(stubGraph));
        expect(kiroCore.evaluate(pred, ctx)).toBe(stubCore.evaluate(pred, ctx));

        for (const target of kiroGraph.nodes) {
          expect(kiroCore.shortestReplay(kiroGraph, random.start, target)).toEqual(
            stubCore.shortestReplay(stubGraph, random.start, target),
          );
        }
        for (const truncated of [false, true]) {
          expect(kiroCore.classify(kiroGraph, random.start, random.goalNodes, random.nodes, truncated)).toEqual(
            stubCore.classify(stubGraph, random.start, random.goalNodes, random.nodes, truncated),
          );
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
