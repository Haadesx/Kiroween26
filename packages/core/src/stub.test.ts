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
