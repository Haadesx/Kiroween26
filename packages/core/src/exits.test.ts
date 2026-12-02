import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { kiroCore as c } from './core.js';
import { body, focus } from './scenarios.js';
import type { Edge, FocusSnapshot, Key, NodeId, Trace } from './types.js';

const NUM_RUNS = 200;

const build = (entries: [NodeId, string, FocusSnapshot][]): Trace['nodes'] => {
  const table: Trace['nodes'] = {};
  for (const [id, macro, snapshot] of entries) table[id] = { macro, focus: snapshot };
  return table;
};

describe('recovery to page-level body from non-dialog rings', () => {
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
      { from: 'x', key: 'Tab', to: 'p' },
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

    const graph = c.buildGraph(table, edges);
    const findings = c.classify(graph, 's', new Set(), table, false);
    // The three cart macro states in the Cursed Checkout trace had exactly this shape: every ring
    // had an Enter/Space button exit, but the old dialog-only guard reported each as a trap.
    expect(findings.filter((finding) => finding.kind === 'trap')).toEqual([]);
  });

  it(`never traps a ring that reaches page-level body via Escape/Enter/Space (${NUM_RUNS} runs)`, () => {
    const pageRingArb = fc
      .tuple(fc.integer({ min: 1, max: 3 }), fc.constantFrom<Key>('Escape', 'Enter', 'Space'))
      .map(([ringSize, exitKey]) => {
        const entries: [NodeId, string, FocusSnapshot][] = [
          ['s', 'P', body],
          ['p', 'P', focus('Skip to cart', null, 'link')],
          ['x', 'X', body],
        ];
        const edges: Edge[] = [
          { from: 's', key: 'Tab', to: 'p' },
          { from: 'p', key: 'Tab', to: 's' },
          { from: 'p', key: 'Enter', to: 'q0' },
        ];
        const ring: NodeId[] = [];
        for (let i = 0; i < ringSize; i++) {
          const id = `q${i}`;
          ring.push(id);
          entries.push([id, 'Q', focus(id, null, 'button')]);
        }
        ring.forEach((id, i) => {
          const next = ring[(i + 1) % ring.length]!;
          edges.push({ from: id, key: 'Tab', to: next }, { from: next, key: 'Shift+Tab', to: id });
        });
        edges.push({ from: 'q0', key: exitKey, to: 'x' }, { from: 'x', key: 'Tab', to: 'p' });
        return { table: build(entries), edges, start: 's' as NodeId, ring };
      });

    fc.assert(
      fc.property(pageRingArb, ({ table, edges, start, ring }) => {
        const findings = c.classify(c.buildGraph(table, edges), start, new Set(), table, false);
        const ringNodes = new Set(ring);
        for (const finding of findings) {
          if (finding.kind === 'trap') expect(finding.nodes.some((node) => ringNodes.has(node))).toBe(false);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
