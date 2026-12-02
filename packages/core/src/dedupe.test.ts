import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { classify, classifyWithMacros } from './classify.js';
import { kiroCore as c } from './core.js';
import { body, focus } from './scenarios.js';
import type { DomSignature, Edge, FocusSnapshot, Key, NodeId, Trace } from './types.js';

const NUM_RUNS = 200;

const nodesTable = (entries: [NodeId, string, FocusSnapshot][]): Trace['nodes'] => {
  const table: Trace['nodes'] = {};
  for (const [id, macro, snapshot] of entries) table[id] = { macro, focus: snapshot };
  return table;
};

const macrosFor = (urls: Record<string, string>): Trace['macros'] =>
  Object.fromEntries(
    Object.entries(urls).map(([macro, url], index): [string, DomSignature] => [
      macro,
      { url, openDialogs: [], expanded: [], focusableHash: `h${index}` },
    ]),
  );

interface DialogCase {
  nodes: Trace['nodes'];
  edges: Edge[];
  macros: Trace['macros'];
  start: NodeId;
  rings: NodeId[][];
}

// A top page ring walks to `count` dialog rings, each in its own macro. Control names are shared
// across rings by default (same selectors), so (container, URL) is what distinguishes them.
const dialogCase = (
  urls: string[],
  options: { withExit?: boolean; distinctControls?: boolean } = {},
): DialogCase => {
  const { withExit = true, distinctControls = false } = options;
  const entries: [NodeId, string, FocusSnapshot][] = [
    ['s', 'P', body],
    ['p', 'P', focus('Skip to cart', null, 'link')],
    ['exit', 'X', body],
  ];
  const edges: Edge[] = [
    { from: 's', key: 'Tab', to: 'p' },
    { from: 'p', key: 'Tab', to: 's' },
  ];
  const rings: NodeId[][] = [];
  urls.forEach((url, index) => {
    const macro = `D${index}`;
    const first = `d${index}a`;
    const second = `d${index}b`;
    const controls = distinctControls ? [`Email ${index}`, `Join ${index}`] : ['Email', 'Join'];
    entries.push(
      [first, macro, focus(controls[0]!, 'Join the Coven', 'textbox')],
      [second, macro, focus(controls[1]!, 'Join the Coven')],
    );
    rings.push([first, second]);
    edges.push(
      { from: 'p', key: 'Enter', to: first },
      { from: first, key: 'Tab', to: second },
      { from: second, key: 'Tab', to: first },
      { from: first, key: 'Shift+Tab', to: second },
      { from: second, key: 'Shift+Tab', to: first },
    );
    if (withExit) edges.push({ from: first, key: 'Escape', to: 'exit' });
  });
  const macros: Record<string, string> = { P: '/cursed-checkout/', X: '/cursed-checkout/' };
  urls.forEach((url, index) => {
    macros[`D${index}`] = url;
  });
  return { nodes: nodesTable(entries), edges, macros: macrosFor(macros), start: 's', rings };
};

describe('classifyWithMacros', () => {
  it('collapses equivalent intentional-loops by container and URL, keeping one witness ring', () => {
    const testCase = dialogCase(['/cursed-checkout/', '/cursed-checkout/', '/cursed-checkout/']);
    const graph = c.buildGraph(testCase.nodes, testCase.edges);

    const grouped = classifyWithMacros(graph, testCase.start, new Set(), testCase.nodes, false, testCase.macros);
    const loops = grouped.filter((finding) => finding.kind === 'intentional-loop');
    expect(loops).toHaveLength(1);
    expect(loops[0]!.container).toBe('Join the Coven');
    expect(testCase.rings.map((ring) => ring.join('\u0000'))).toContain(loops[0]!.nodes.join('\u0000'));
    expect(c.shortestReplay(graph, testCase.start, loops[0]!.nodes[0]!)).toEqual(loops[0]!.replay);

    // CoreApi.classify keeps the documented per-ring behaviour: no implicit grouping.
    const perRing = classify(graph, testCase.start, new Set(), testCase.nodes, false);
    expect(perRing.filter((finding) => finding.kind === 'intentional-loop')).toHaveLength(3);
  });

  it('does not merge identical dialogs on different URLs', () => {
    const testCase = dialogCase(['/cursed-checkout/', '/haunted-settings/', '/confirmation/']);
    const graph = c.buildGraph(testCase.nodes, testCase.edges);
    const loops = classifyWithMacros(
      graph,
      testCase.start,
      new Set(),
      testCase.nodes,
      false,
      testCase.macros,
    ).filter((finding) => finding.kind === 'intentional-loop');
    expect(loops).toHaveLength(3);
  });

  it('does not merge same-name dialogs whose controls differ', () => {
    const testCase = dialogCase(['/cursed-checkout/', '/cursed-checkout/', '/cursed-checkout/'], {
      distinctControls: true,
    });
    const graph = c.buildGraph(testCase.nodes, testCase.edges);
    const loops = classifyWithMacros(
      graph,
      testCase.start,
      new Set(),
      testCase.nodes,
      false,
      testCase.macros,
    ).filter((finding) => finding.kind === 'intentional-loop');
    expect(loops).toHaveLength(3);
  });

  it('ignores a body arrival when the URL path changed (a real navigation)', () => {
    const entries: [NodeId, string, FocusSnapshot][] = [
      ['s', 'P', body],
      ['p', 'P', focus('Skip to cart', null, 'link')],
      ['c', 'C', body],
      ['q', 'P2', body],
    ];
    const edges: Edge[] = [
      { from: 's', key: 'Tab', to: 'p' },
      { from: 'p', key: 'Tab', to: 's' },
      { from: 'p', key: 'Enter', to: 'c' },
      { from: 'p', key: 'Enter', to: 'q' },
    ];
    const nodes = nodesTable(entries);
    const macros = macrosFor({ P: '/cursed-checkout/', P2: '/cursed-checkout/', C: '/cursed-checkout/confirmation/' });
    const graph = c.buildGraph(nodes, edges);

    const urls = classifyWithMacros(graph, 's', new Set(), nodes, false, macros).filter(
      (finding) => finding.kind === 'focus-lost',
    );
    expect(urls).toHaveLength(1);
    expect(urls[0]!.nodes).toEqual(['q']);

    // Without the URL table, the documented CoreApi behaviour still reports both arrivals.
    const both = classify(graph, 's', new Set(), nodes, false).filter((finding) => finding.kind === 'focus-lost');
    expect(both[0]!.nodes).toEqual(['c', 'q']);
  });

  it(`collapses N equivalent rings in one URL (${NUM_RUNS} runs)`, () => {
    const caseArb = fc.integer({ min: 2, max: 5 }).map((count) => dialogCase(Array<string>(count).fill('/page/')));
    fc.assert(
      fc.property(caseArb, (testCase) => {
        const graph = c.buildGraph(testCase.nodes, testCase.edges);
        const loops = classifyWithMacros(
          graph,
          testCase.start,
          new Set(),
          testCase.nodes,
          false,
          testCase.macros,
        ).filter((finding) => finding.kind === 'intentional-loop');
        expect(loops).toHaveLength(1);
        expect(testCase.rings.map((ring) => ring.join('\u0000'))).toContain(loops[0]!.nodes.join('\u0000'));
        expect(classify(graph, testCase.start, new Set(), testCase.nodes, false).filter(
          (finding) => finding.kind === 'intentional-loop',
        )).toHaveLength(testCase.rings.length);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it(`reports a body arrival only when the URL is unchanged (${NUM_RUNS} runs)`, () => {
    const arrivalArb = fc.tuple(fc.boolean(), fc.constantFrom<Key>('Enter', 'Space')).map(([sameUrl, key]) => {
      const entries: [NodeId, string, FocusSnapshot][] = [
        ['s', 'P', body],
        ['p', 'P', focus('Skip to cart', null, 'link')],
        ['lost', 'L', body],
      ];
      const edges: Edge[] = [
        { from: 's', key: 'Tab', to: 'p' },
        { from: 'p', key: 'Tab', to: 's' },
        { from: 'p', key: key, to: 'lost' },
      ];
      const macros = macrosFor({ P: '/page/', L: sameUrl ? '/page/' : '/confirmation/' });
      return { nodes: nodesTable(entries), edges, macros, sameUrl };
    });
    fc.assert(
      fc.property(arrivalArb, ({ nodes, edges, macros, sameUrl }) => {
        const graph = c.buildGraph(nodes, edges);
        const lost = classifyWithMacros(graph, 's', new Set(), nodes, false, macros).filter(
          (finding) => finding.kind === 'focus-lost',
        );
        expect(lost).toHaveLength(sameUrl ? 1 : 0);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
