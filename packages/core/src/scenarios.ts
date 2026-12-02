import type {
  DomSignature,
  Edge,
  FocusSnapshot,
  NodeId,
  Predicate,
  PredicateContext,
  Trace,
} from './types.js';

export const focus = (name: string, inDialog: string | null = null, role = 'button'): FocusSnapshot => ({
  selector: `#${name}`,
  role,
  name,
  tag: 'button',
  inDialog,
  rect: null,
  visibleFocus: true,
  isBody: false,
});

export const body: FocusSnapshot = { ...focus(''), selector: 'body', role: null, tag: 'body', isBody: true };

export const nodes = (spec: Record<string, FocusSnapshot>, macro = 'm'): Trace['nodes'] =>
  Object.fromEntries(Object.entries(spec).map(([id, snapshot]) => [id, { macro, focus: snapshot }]));

export interface Scenario {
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

/** The seven accepted stub scenarios, as data shared by the fixtures and the regression tests. */
export const scenarios: Scenario[] = [
  {
    name: 'dialog with no exit is a trap',
    sig,
    nodes: {
      ...nodes({ a: body, b: focus('b') }),
      ...nodes({ d1: focus('Email', 'Join the Coven', 'textbox'), d2: focus('Join', 'Join the Coven') }, 'dialog'),
    },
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
    nodes: {
      ...nodes({ a: body, b: focus('b') }),
      ...nodes({ d1: focus('Name', 'Settings', 'textbox'), d2: focus('Save', 'Settings') }, 'dialog'),
    },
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
    nodes: {
      ...nodes({ a: body, b: focus('b') }),
      ...nodes({ d1: focus('Email', 'Join the Coven', 'textbox'), d2: focus('Join', 'Join the Coven') }, 'dialog'),
    },
    edges: page,
    start: 'a',
    goals: new Set(),
    truncated: true,
    predicate,
    context,
  },
  {
    name: 'observed Escape to a dead-end focus does not prove recovery',
    sig,
    nodes: {
      ...nodes({ a: body, b: focus('b'), x: focus('x') }),
      ...nodes({ d1: focus('Email', 'Coven', 'textbox'), d2: focus('Join', 'Coven') }, 'dialog'),
    },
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
    nodes: {
      ...nodes({ a: body, b: focus('Change familiar') }),
      ...nodes({ d1: focus('Confirm', 'Familiar'), d2: focus('Cancel', 'Familiar'), body }, 'dialog'),
    },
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

export const scenario = (name: string): Scenario => {
  const found = scenarios.find((candidate) => candidate.name === name);
  if (!found) throw new Error(`unknown scenario: ${name}`);
  return found;
};
