import { describe, expect, it } from 'vitest';
import { kiroCore as c } from './core.js';
import { body, focus } from './scenarios.js';
import type { Edge, FocusSnapshot, NodeId, Trace } from './types.js';

type Entry = [NodeId, string, FocusSnapshot];

const build = (entries: Entry[]): Trace['nodes'] => {
  const table: Trace['nodes'] = {};
  for (const [id, macro, snapshot] of entries) table[id] = { macro, focus: snapshot };
  return table;
};

const classify = (table: Trace['nodes'], edges: Edge[], start: NodeId) =>
  c.classify(c.buildGraph(table, edges), start, new Set(), table, false);

const dialogRings: [string, [NodeId, FocusSnapshot], [NodeId, FocusSnapshot]][] = [
  ['D', ['d0', focus('Email', 'Join the Coven', 'textbox')], ['d1', focus('Join', 'Join the Coven')]],
  ['E', ['e0', focus('Email', 'Join the Coven', 'textbox')], ['e1', focus('Join', 'Join the Coven')]],
  ['F', ['f0', focus('Email', 'Join the Coven', 'textbox')], ['f1', focus('Join', 'Join the Coven')]],
  ['G', ['g0', focus('Email', 'Join the Coven', 'textbox')], ['g1', focus('Join', 'Join the Coven')]],
];

// Page ring Q walks to the dialog once per macro state; withExit adds an observed Escape from each
// dialog ring to a dead end, turning every trap candidate into an intentional-loop.
const fragmentedDialogCase = (withExit: boolean): { entries: Entry[]; edges: Edge[] } => {
  const entries: Entry[] = [
    ['s', 'P', body],
    ['p', 'P', focus('Skip to cart', null, 'link')],
    ['q0', 'Q', focus('Checkout')],
    ['q1', 'Q', focus('Remove Ghost Lantern')],
    ['q2', 'Q', focus('Potions & Peril', null, 'link')],
    ['q3', 'Q', focus('Remove Spirit Board')],
  ];
  for (const [macro, first, second] of dialogRings) {
    entries.push([first[0], macro, first[1]], [second[0], macro, second[1]]);
  }

  const edges: Edge[] = [
    { from: 's', key: 'Tab', to: 'p' },
    { from: 'p', key: 'Tab', to: 's' },
    { from: 'p', key: 'Enter', to: 'q0' },
    { from: 'q0', key: 'Tab', to: 'q1' },
    { from: 'q1', key: 'Tab', to: 'q2' },
    { from: 'q2', key: 'Tab', to: 'q3' },
    { from: 'q3', key: 'Tab', to: 'q0' },
  ];
  dialogRings.forEach(([, first, second], index) => {
    edges.push(
      { from: `q${index}`, key: 'Enter', to: first[0] },
      { from: first[0], key: 'Tab', to: second[0] },
      { from: second[0], key: 'Tab', to: first[0] },
      { from: first[0], key: 'Shift+Tab', to: second[0] },
      { from: second[0], key: 'Shift+Tab', to: first[0] },
    );
  });
  if (withExit) {
    entries.push(['x', 'X', body]);
    for (const [, first] of dialogRings) edges.push({ from: first[0], key: 'Escape', to: 'x' });
  }
  return { entries, edges };
};

// Mirrors /tmp/cursed.trace.json (dev 5a67f93, 32 nodes): the page appears in several macro states
// after cart changes, and the same dialog is recorded once per dialog macro.
describe('trap findings on fragmented macros', () => {
  it('does not call a page ring a trap when a button or link can leave it', () => {
    const edges: Edge[] = [
      { from: 's', key: 'Tab', to: 'p' },
      { from: 'p', key: 'Tab', to: 's' },
      { from: 'p', key: 'Enter', to: 'q0' },
      { from: 'q0', key: 'Tab', to: 'q1' },
      { from: 'q1', key: 'Tab', to: 'q0' },
      { from: 'q0', key: 'Shift+Tab', to: 'q1' },
      { from: 'q1', key: 'Shift+Tab', to: 'q0' },
      { from: 'q0', key: 'Enter', to: 'x' },
    ];
    const table = build(
      [
        ['s', 'P', body],
        ['p', 'P', focus('Skip to cart', null, 'link')],
        ['q0', 'Q', focus('Checkout')],
        ['q1', 'Q', focus('Remove Ghost Lantern')],
        ['x', 'Q', body],
      ],
    );

    const findings = classify(table, edges, 's');
    expect(findings.filter((finding) => finding.kind === 'trap')).toEqual([]);
  });

  it('collapses the same dialog across macro states into one trap', () => {
    const { entries, edges } = fragmentedDialogCase(false);
    const table = build(entries);
    const graph = c.buildGraph(table, edges);
    const findings = c.classify(graph, 's', new Set(), table, false);
    const traps = findings.filter((finding) => finding.kind === 'trap');

    expect(traps).toHaveLength(1);
    expect(traps[0]).toMatchObject({
      container: 'Join the Coven',
      nodes: ['d0', 'd1'],
      replay: ['Tab', 'Enter', 'Enter'],
    });
    // The reported ring must be the one its own replay lands in: nodes[0] is what explorer cycles.
    expect(c.shortestReplay(graph, 's', traps[0]!.nodes[0]!)).toEqual(traps[0]!.replay);
    expect(findings.map((finding) => finding.kind)).toContain('blocked');
  });

  it('collapses the same dialog across macro states into one intentional-loop', () => {
    const { entries, edges } = fragmentedDialogCase(true);
    const table = build(entries);
    const graph = c.buildGraph(table, edges);
    const findings = c.classify(graph, 's', new Set(), table, false);
    const loops = findings.filter((finding) => finding.kind === 'intentional-loop');

    expect(loops).toHaveLength(1);
    expect(loops[0]).toMatchObject({
      container: 'Join the Coven',
      nodes: ['d0', 'd1'],
      replay: ['Tab', 'Enter', 'Enter'],
    });
    expect(findings.filter((finding) => finding.kind === 'trap')).toEqual([]);
    expect(c.shortestReplay(graph, 's', loops[0]!.nodes[0]!)).toEqual(loops[0]!.replay);
  });

  it('keeps same-name dialogs with different controls as separate traps', () => {
    const edges: Edge[] = [
      { from: 's', key: 'Tab', to: 'p' },
      { from: 'p', key: 'Tab', to: 's' },
      { from: 'p', key: 'Enter', to: 'x0' },
      { from: 'p', key: 'Enter', to: 'y0' },
      { from: 'x0', key: 'Tab', to: 'x1' },
      { from: 'x1', key: 'Tab', to: 'x0' },
      { from: 'y0', key: 'Tab', to: 'y1' },
      { from: 'y1', key: 'Tab', to: 'y0' },
    ];
    const table = build([
      ['s', 'P', body],
      ['p', 'P', focus('Skip to cart', null, 'link')],
      ['x0', 'X', focus('Email', 'Join the Coven', 'textbox')],
      ['x1', 'X', focus('Join', 'Join the Coven')],
      ['y0', 'Y', focus('Other', 'Join the Coven', 'textbox')],
      ['y1', 'Y', focus('Save', 'Join the Coven')],
    ]);

    const traps = classify(table, edges, 's').filter((finding) => finding.kind === 'trap');
    expect(traps.map((finding) => finding.nodes)).toEqual([
      ['x0', 'x1'],
      ['y0', 'y1'],
    ]);
  });
});
