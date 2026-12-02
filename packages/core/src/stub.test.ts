import { describe, expect, it } from 'vitest';
import { stubCore as c } from './stub.js';
import type { Edge, FocusSnapshot, Trace } from './types.js';

const focus = (name: string, inDialog: string | null = null, role = 'button'): FocusSnapshot => ({
  selector: `#${name}`, role, name, tag: 'button', inDialog, rect: null, visibleFocus: true, isBody: false,
});
const nodes = (spec: Record<string, FocusSnapshot>, macro = 'm'): Trace['nodes'] =>
  Object.fromEntries(Object.entries(spec).map(([id, f]) => [id, { macro, focus: f }]));

// Page ring a<->b, Enter on b opens a dialog ring d1<->d2.
const page: Edge[] = [
  { from: 'a', key: 'Tab', to: 'b' }, { from: 'b', key: 'Tab', to: 'a' },
  { from: 'b', key: 'Enter', to: 'd1' },
  { from: 'd1', key: 'Tab', to: 'd2' }, { from: 'd2', key: 'Tab', to: 'd1' },
];

describe('stub core', () => {
  it('flags a dialog with no exit as a trap', () => {
    const n = nodes({ a: focus('a'), b: focus('b'), d1: focus('Email', 'Join the Coven', 'textbox'), d2: focus('Join', 'Join the Coven') });
    const f = c.classify(c.buildGraph(n, page), 'a', new Set(), n, false);
    expect(f.filter((x) => x.kind === 'trap')).toEqual([expect.objectContaining({ container: 'Join the Coven', replay: ['Tab', 'Enter'] })]);
  });

  it('calls an escapable dialog loop intentional, never a trap', () => {
    const edges = [...page, { from: 'd1', key: 'Escape', to: 'b' } as Edge];
    const n = nodes({ a: focus('a'), b: focus('b'), d1: focus('Name', 'Settings', 'textbox'), d2: focus('Save', 'Settings') });
    const kinds = c.classify(c.buildGraph(n, edges), 'a', new Set(), n, false).map((x) => x.kind);
    expect(kinds).toContain('intentional-loop');
    expect(kinds).not.toContain('trap');
  });

  it('does not assert a trap on a truncated graph (#4)', () => {
    const n = nodes({ a: focus('a'), b: focus('b'), d1: focus('Email', 'Join the Coven', 'textbox'), d2: focus('Join', 'Join the Coven') });
    const kinds = c.classify(c.buildGraph(n, page), 'a', new Set(), n, true).map((x) => x.kind);
    expect(kinds).not.toContain('trap');
  });

  it('treats an observed Escape to a dead-end macro as intentional-loop, not trap (#4)', () => {
    const edges = [...page, { from: 'd1', key: 'Escape', to: 'x' } as Edge];
    const n = nodes({ a: focus('a'), b: focus('b'), d1: focus('Email', 'Coven', 'textbox'), d2: focus('Join', 'Coven'), x: focus('x') });
    const kinds = c.classify(c.buildGraph(n, edges), 'a', new Set(), n, false).map((x) => x.kind);
    expect(kinds).toContain('intentional-loop');
    expect(kinds).not.toContain('trap');
  });

  it('keeps a native dialog ring that tabs through <body> intentional (#15)', () => {
    const body: FocusSnapshot = { ...focus(''), selector: 'body', role: null, tag: 'body', isBody: true };
    const edges: Edge[] = [
      { from: 'a', key: 'Tab', to: 'b' }, { from: 'b', key: 'Tab', to: 'a' }, { from: 'b', key: 'Enter', to: 'd1' },
      { from: 'd1', key: 'Tab', to: 'd2' }, { from: 'd2', key: 'Tab', to: 'body' }, { from: 'body', key: 'Tab', to: 'd1' },
      { from: 'd2', key: 'Shift+Tab', to: 'd1' }, { from: 'd1', key: 'Escape', to: 'b' },
    ];
    const n = nodes({ a: focus('a'), b: focus('Change familiar'), d1: focus('Confirm', 'Familiar'), d2: focus('Cancel', 'Familiar'), body });
    const f = c.classify(c.buildGraph(n, edges), 'a', new Set(), n, false);
    expect(f.map((x) => x.kind)).not.toContain('trap');
    expect(f.find((x) => x.kind === 'intentional-loop')?.container).toBe('Familiar');
  });

  it('reports completed with the shortest replay', () => {
    const n = nodes({ a: focus('a'), b: focus('b'), d1: focus('d1'), d2: focus('d2') });
    const done = c.classify(c.buildGraph(n, page), 'a', new Set(['d2']), n, false).find((x) => x.kind === 'completed');
    expect(done?.replay).toEqual(['Tab', 'Enter', 'Tab']);
  });

  it('hashes signatures deterministically and evaluates predicates', () => {
    const sig = { url: '/x', openDialogs: [], expanded: [], focusableHash: 'h' };
    expect(c.stateHash(sig)).toBe(c.stateHash({ ...sig }));
    expect(c.evaluate({ type: 'all', of: [{ type: 'textVisible', text: 'Order placed' }, { type: 'urlMatches', pattern: 'confirm' }] },
      { url: '/confirmation', visibleText: 'Order placed!', focus: focus('x') })).toBe(true);
  });
});
