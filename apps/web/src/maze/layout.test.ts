import { describe, expect, it } from 'vitest';
import type { Edge, NodeId, Trace } from '@tabquest/core';
import {
  BADGE_H,
  blockedText,
  countFocusStops,
  findStartNode,
  layoutMaze,
  nodeAtStep,
  orderMacros,
  ringOrder,
  ROOM_PAD,
  TILE_H,
  trailNodes,
  wrapLabel,
} from './layout';

import sampleJson from '../../../../traces/sample/cursed.sample.trace.json';
import fixedGoldenJson from '../../../../traces/golden/cursed-checkout-fixed.trace.json';
// The fixture predates the generated types: `key` widens to string in JSON inference.
const sample = sampleJson as unknown as Trace;
/** The golden recording the app actually ships for the fixed checkout. */
const fixedGolden = fixedGoldenJson as unknown as Trace;

function makeTrace(overrides: Pick<Trace, 'nodes' | 'macros' | 'edges'> & Partial<Trace>): Trace {
  return {
    schema: 'tabquest.trace/v1',
    task: {
      id: 'synthetic',
      title: 'Synthetic trace',
      startUrl: '/',
      goal: { type: 'textVisible', text: 'done' },
      keys: ['Tab', 'Shift+Tab', 'Enter', 'Space', 'Escape'],
      bounds: { maxMacroStates: 8, maxTabRing: 80, maxDepth: 25, timeoutMs: 90000 },
    },
    recordedAt: '2026-12-02T00:00:00.000Z',
    engine: 'playwright',
    browser: 'test',
    steps: [],
    findings: [],
    stats: { macroStates: 0, nodes: 0, presses: 0, ms: 0, truncated: false },
    ...overrides,
  };
}

function node(macro: string, index: number, name: string, dialog: string | null = null) {
  return {
    macro,
    focus: {
      selector: `#${macro}-${index}`,
      role: 'button',
      name,
      tag: 'button',
      inDialog: dialog,
      rect: null,
      visibleFocus: true,
      isBody: false,
    },
  };
}

describe('layoutMaze on the sample trace', () => {
  const layout = layoutMaze(sample);

  it('draws one room per macro, in BFS order from the start node', () => {
    expect(layout.rooms.map((room) => room.macro)).toEqual(['5061ba0a', '5544bfb9']);
    expect(layout.rooms.map((room) => room.label)).toEqual(['Page', 'Join the Coven']);
  });

  it('lays every node out on a tile: 8 tiles in ring order', () => {
    expect(layout.rooms[0]?.tiles.map((tile) => tile.node)).toEqual([
      '5061ba0a#0',
      '5061ba0a#1',
      '5061ba0a#2',
      '5061ba0a#3',
      '5061ba0a#4',
      '5061ba0a#5',
    ]);
    expect(layout.rooms[1]?.tiles.map((tile) => tile.node)).toEqual(['5544bfb9#0', '5544bfb9#1']);
    expect(layout.tiles.size).toBe(8);
    expect(layout.summary).toContain('2 rooms');
    expect(layout.summary).toContain('8 places the keyboard reaches');
  });

  it('starts on the body node and identifies the step-9 node', () => {
    expect(layout.startNode).toBe('5061ba0a#0');
    expect(nodeAtStep(sample, 0)).toBe('5061ba0a#0');
    expect(nodeAtStep(sample, 1)).toBe('5061ba0a#1');
    expect(nodeAtStep(sample, 9)).toBe('5544bfb9#0');
    expect(nodeAtStep(sample, 99)).toBe('5544bfb9#0');
  });

  it('trails the presses that came before the current step', () => {
    expect(trailNodes(sample, 0)).toEqual([]);
    expect(trailNodes(sample, 1)).toEqual([]);
    expect(trailNodes(sample, 2)).toEqual(['5061ba0a#1']);
    expect(trailNodes(sample, 9)).toHaveLength(8);
  });

  it('marks the trap in the dialog room and the blocked start in the page room', () => {
    const trap = layout.markers.find((marker) => marker.kind === 'trap');
    const blocked = layout.markers.find((marker) => marker.kind === 'blocked');

    expect(trap?.room).toBe('5544bfb9');
    expect(trap?.label).toBe('No keyboard exit');
    expect(trap?.title).toContain('Join the Coven');
    expect(blocked?.room).toBe('5061ba0a');
    expect(layout.rooms[1]?.kinds).toContain('trap');
    expect(layout.rooms[0]?.kinds).toContain('blocked');
  });

  it('draws the cross-room Enter/Space passage as one connector with a key glyph', () => {
    expect(layout.connectors).toHaveLength(1);
    const connector = layout.connectors[0];
    expect(connector?.from).toBe('5061ba0a#5');
    expect(connector?.to).toBe('5544bfb9#0');
    expect(connector?.keys).toEqual(['Enter', 'Space']);
    expect(connector?.label).toBe('⏎ ␣');
    expect(connector?.title).toContain('Enter or Space');
    expect(connector?.d.startsWith('M')).toBe(true);
  });

  it('keeps every tile inside its room and every room inside the viewBox', () => {
    for (const room of layout.rooms) {
      expect(room.x).toBeGreaterThanOrEqual(0);
      expect(room.y).toBeGreaterThanOrEqual(0);
      expect(room.x + room.w).toBeLessThanOrEqual(layout.width);
      expect(room.y + room.h).toBeLessThanOrEqual(layout.height);
      for (const tile of room.tiles) {
        expect(tile.x).toBeGreaterThanOrEqual(room.x + ROOM_PAD - 0.01);
        expect(tile.y).toBeGreaterThanOrEqual(room.y + ROOM_PAD);
        expect(tile.x + tile.w).toBeLessThanOrEqual(room.x + room.w - ROOM_PAD + 0.01);
        expect(tile.y + tile.h).toBeLessThanOrEqual(room.y + room.h - ROOM_PAD + 0.01);
      }
    }
  });

  it('is deterministic: same trace, same coordinates', () => {
    const clone = JSON.parse(JSON.stringify(sample)) as Trace;
    const again = layoutMaze(clone);

    expect(again.width).toBe(layout.width);
    expect(again.height).toBe(layout.height);
    expect([...again.tiles.entries()]).toEqual([...layout.tiles.entries()]);
    expect(again.markers).toEqual(layout.markers);
    expect(again.connectors).toEqual(layout.connectors);
  });
});

describe('layout helpers', () => {
  it('appends nodes the Tab ring never reaches as leftovers', () => {
    const nodes = {
      'aa#0': node('aa', 0, 'Start'),
      'aa#1': node('aa', 1, 'Second'),
      'aa#2': node('aa', 2, 'Orphan'),
    };
    const edges: Edge[] = [
      { from: 'aa#0' as NodeId, key: 'Tab', to: 'aa#1' as NodeId },
      { from: 'aa#1' as NodeId, key: 'Tab', to: 'aa#0' as NodeId },
    ];
    const trace = makeTrace({ nodes, macros: {}, edges });

    const order = ringOrder(trace, 'aa');
    expect(order.map((entry) => entry.node)).toEqual(['aa#0', 'aa#1', 'aa#2']);
    expect(order.map((entry) => entry.leftover)).toEqual([false, false, true]);
  });

  it('an autofocused control with zero Tab observations is not a Tab stop (hades-codex #191 finding 2)', () => {
    // Enter-only task: focus starts on an autofocus button and the only edge is an Enter self-loop.
    const nodes = { 'aa#0': node('aa', 0, 'Cast spell') };
    const edges: Edge[] = [{ from: 'aa#0' as NodeId, key: 'Enter', to: 'aa#0' as NodeId }];
    const trace = makeTrace({
      nodes,
      macros: { aa: { url: '/', openDialogs: [], expanded: [], focusableHash: 'aa' } },
      edges,
      steps: [{ i: 1, key: 'Enter', node: 'aa#0' as NodeId, t: 0 }],
    });

    expect(ringOrder(trace, 'aa')).toEqual([{ node: 'aa#0', leftover: true }]);
    const layout = layoutMaze(trace, 'replay');
    const tile = layout.tiles.get('aa#0' as NodeId);
    // Still drawn as a focus position, just not counted as a Tab stop.
    expect(tile, 'the initial control stays visible').toBeDefined();
    expect(tile?.title).toContain('not on the loop');
    const room = layout.rooms[0];
    expect(room === undefined ? null : countFocusStops(room.tiles)).toEqual({ stops: 0, offLoop: 1 });
  });

  it('a reverse-only (Shift+Tab) audit counts the stops it reached (hades-codex #191 review 2, finding 2)', () => {
    const body = node('aa', 0, 'Page');
    body.focus.isBody = true;
    const nodes = { 'aa#0': body, 'aa#1': node('aa', 1, 'A'), 'aa#2': node('aa', 2, 'B') };
    const edges: Edge[] = [
      { from: 'aa#0' as NodeId, key: 'Shift+Tab', to: 'aa#1' as NodeId },
      { from: 'aa#1' as NodeId, key: 'Shift+Tab', to: 'aa#2' as NodeId },
      { from: 'aa#2' as NodeId, key: 'Shift+Tab', to: 'aa#0' as NodeId },
    ];
    const base = makeTrace({
      nodes,
      macros: { aa: { url: '/', openDialogs: [], expanded: [], focusableHash: 'aa' } },
      edges,
      steps: [
        { i: 1, key: 'Shift+Tab', node: 'aa#1' as NodeId, t: 0 },
        { i: 2, key: 'Shift+Tab', node: 'aa#2' as NodeId, t: 0 },
      ],
    });
    const trace = { ...base, task: { ...base.task, keys: ['Shift+Tab' as const] } };

    const room = layoutMaze(trace, 'replay').rooms[0];
    expect(room === undefined ? null : countFocusStops(room.tiles)).toEqual({ stops: 2, offLoop: 0 });
  });

  it('a reverse-only audit that stops at B before returning to body still counts both stops (hades-codex #191 review 3)', () => {
    // Open path body → A → B by Shift+Tab: after inversion body has no outgoing edge, so the
    // ordering walk visits only body and A and B arrive through the append pass.
    const body = node('aa', 0, 'Page');
    body.focus.isBody = true;
    const nodes = { 'aa#0': body, 'aa#1': node('aa', 1, 'A'), 'aa#2': node('aa', 2, 'B') };
    const edges: Edge[] = [
      { from: 'aa#0' as NodeId, key: 'Shift+Tab', to: 'aa#1' as NodeId },
      { from: 'aa#1' as NodeId, key: 'Shift+Tab', to: 'aa#2' as NodeId },
    ];
    const base = makeTrace({
      nodes,
      macros: { aa: { url: '/', openDialogs: [], expanded: [], focusableHash: 'aa' } },
      edges,
      steps: [
        { i: 1, key: 'Shift+Tab', node: 'aa#1' as NodeId, t: 0 },
        { i: 2, key: 'Shift+Tab', node: 'aa#2' as NodeId, t: 0 },
      ],
    });
    const trace = { ...base, task: { ...base.task, keys: ['Shift+Tab' as const] } };

    const room = layoutMaze(trace, 'replay').rooms[0];
    expect(room === undefined ? null : countFocusStops(room.tiles)).toEqual({ stops: 2, offLoop: 0 });
  });

  it('a first control whose only Tab is a self-loop is still one Tab stop', () => {
    // A lone control Tab keeps focus on: the trace observed one Tab stop.
    const nodes = { 'aa#0': node('aa', 0, 'Only') };
    const edges: Edge[] = [{ from: 'aa#0' as NodeId, key: 'Tab', to: 'aa#0' as NodeId }];
    const trace = makeTrace({ nodes, macros: {}, edges });
    expect(ringOrder(trace, 'aa')).toEqual([{ node: 'aa#0', leftover: false }]);
  });

  it('a first control reached only by Tab from another state is a Tab stop', () => {
    const nodes = { 'aa#0': node('aa', 0, 'Target'), 'bb#0': node('bb', 0, 'Elsewhere') };
    const edges: Edge[] = [{ from: 'bb#0' as NodeId, key: 'Tab', to: 'aa#0' as NodeId }];
    const trace = makeTrace({ nodes, macros: {}, edges });
    expect(ringOrder(trace, 'aa')).toEqual([{ node: 'aa#0', leftover: false }]);
  });

  it('orders rooms by BFS across cross-macro edges, then by focus index', () => {
    const nodes = {
      'm1#0': node('m1', 0, 'One'),
      'm2#0': node('m2', 0, 'Two'),
      'm3#0': node('m3', 0, 'Three'),
      'm0#0': node('m0', 0, 'Zero'),
    };
    const edges: Edge[] = [
      { from: 'm1#0' as NodeId, key: 'Enter', to: 'm3#0' as NodeId },
      { from: 'm3#0' as NodeId, key: 'Enter', to: 'm2#0' as NodeId },
    ];
    const trace = makeTrace({ nodes, macros: {}, edges });

    expect(findStartNode(trace)).toBe('m0#0');
    expect(orderMacros(trace, 'm1#0')).toEqual(['m1', 'm3', 'm2', 'm0']);
  });

  it('fits 8 rooms into a legible grid without overlapping', () => {
    const nodes: Trace['nodes'] = {};
    const macros: Trace['macros'] = {};
    const edges: Edge[] = [];
    for (let macro = 0; macro < 8; macro += 1) {
      const id = `m${macro}`;
      // Distinct URLs keep these eight macros as eight rooms; the grouping tests below cover the
      // case where they share a screen.
      macros[id] = { url: `/screen-${macro}/`, openDialogs: [], expanded: [], focusableHash: id };
      for (let index = 0; index < 3; index += 1) {
        nodes[`${id}#${index}`] = node(id, index, `Control ${macro}.${index}`);
        if (index > 0) edges.push({ from: `${id}#${index - 1}`, key: 'Tab', to: `${id}#${index}` });
      }
      if (macro > 0) edges.push({ from: `m${macro - 1}#0`, key: 'Enter', to: `${id}#0` });
    }
    const trace = makeTrace({ nodes, macros, edges });
    const layout = layoutMaze(trace);

    expect(layout.rooms).toHaveLength(8);
    for (const [index, room] of layout.rooms.entries()) {
      for (const other of layout.rooms.slice(index + 1)) {
        const apart =
          room.x + room.w <= other.x ||
          other.x + other.w <= room.x ||
          room.y + room.h <= other.y ||
          other.y + other.h <= room.y;
        expect(apart).toBe(true);
      }
    }
    // Eight rooms stay a three-column grid; the pane scrolls vertically rather than shrinking the
    // type, so a tall drawing is acceptable and only the column count has to stay sane.
    expect(layout.rooms).toHaveLength(8);
    expect(layout.width).toBeLessThan(1700);
    expect(layout.height).toBeLessThan(2400);
  });
});

/** A trace shaped like a real recording: one screen, several macros (focusable-set changes). */
function groupedTrace(options: {
  url: string;
  dialog: string | null;
  variants: number;
  nodesPerVariant: number;
  stepsInVariant?: number[];
}): Trace {
  const { url, dialog, variants, nodesPerVariant, stepsInVariant = [0] } = options;
  const nodes: Trace['nodes'] = {};
  const macros: Trace['macros'] = {};
  const edges: Edge[] = [];
  const steps: Trace['steps'] = [];
  for (let variant = 0; variant < variants; variant += 1) {
    const macro = `v${variant}`;
    macros[macro] = { url, openDialogs: dialog === null ? [] : [dialog], expanded: [], focusableHash: `${macro}-hash` };
    for (let index = 0; index < nodesPerVariant; index += 1) {
      const node = `${macro}#${index}`;
      nodes[node] = {
        macro,
        focus: {
          selector: `#${macro}-${index}`,
          role: 'button',
          name: `Control ${variant}.${index}`,
          tag: 'button',
          inDialog: dialog,
          rect: null,
          visibleFocus: true,
          isBody: false,
        },
      };
      if (index > 0) edges.push({ from: `${macro}#${index - 1}`, key: 'Tab', to: node });
    }
    edges.push({ from: `${macro}#${nodesPerVariant - 1}`, key: 'Tab', to: `${macro}#0` });
  }
  stepsInVariant.forEach((variant, order) => {
    steps.push({ i: order + 1, key: 'Tab', node: `v${variant}#0`, t: order * 100 });
  });
  return makeTrace({ nodes, macros, edges, steps });
}

describe('scaling to real recorded traces', () => {
  it('groups macros that share a URL and the same dialog into one room of variant rings', () => {
    const trace = groupedTrace({ url: '/checkout/', dialog: 'Join the Coven', variants: 4, nodesPerVariant: 3 });
    const layout = layoutMaze(trace);

    expect(layout.rooms).toHaveLength(1);
    const room = layout.rooms[0];
    expect(room?.label).toBe('Join the Coven');
    // One visited variant plus one filler is drawn; the other two are folded.
    expect(room?.variants).toHaveLength(2);
    expect(room?.hiddenVariants).toBe(2);
    expect(room?.hiddenNodes).toBe(6);
    expect(room?.variants[0]?.visited).toBe(true);
    expect(room?.variants[1]?.visited).toBe(false);
    expect(layout.foldedVariants).toBe(2);
  });

  it('keeps every replay step on a drawn tile even when the room has many variants', () => {
    const trace = groupedTrace({
      url: '/checkout/?fixed=1',
      dialog: null,
      variants: 8,
      nodesPerVariant: 4,
      stepsInVariant: [0, 2, 5, 7],
    });
    const layout = layoutMaze(trace);

    expect(layout.rooms).toHaveLength(1);
    expect(layout.rooms[0]?.variants).toHaveLength(4);
    expect(layout.rooms[0]?.hiddenVariants).toBe(4);
    for (const step of trace.steps) {
      expect(layout.tiles.has(step.node), `step ${step.i} node ${step.node} must have a tile`).toBe(true);
      expect(nodeAtStep(trace, step.i)).toBe(step.node);
    }
  });

  it('is deterministic across renders for a grouped trace', () => {
    const trace = groupedTrace({
      url: '/checkout/',
      dialog: 'Join the Coven',
      variants: 5,
      nodesPerVariant: 4,
      stepsInVariant: [0, 3],
    });
    const first = layoutMaze(trace);
    const second = layoutMaze(structuredClone(trace));

    expect([...second.tiles.entries()]).toEqual([...first.tiles.entries()]);
    expect(second.rooms.map((room) => room.macro)).toEqual(first.rooms.map((room) => room.macro));
    expect(second.width).toBe(first.width);
    expect(second.height).toBe(first.height);
  });

  it('folds identical findings in one room into a single counted marker', () => {
    const trace = groupedTrace({
      url: '/checkout/?fixed=1',
      dialog: 'Join the Coven',
      variants: 3,
      nodesPerVariant: 3,
      stepsInVariant: [0, 1],
    });
    const looped: Trace = {
      ...trace,
      findings: [0, 1, 2].map((index) => ({
        kind: 'intentional-loop' as const,
        nodes: [`v${index}#0`],
        container: 'Join the Coven',
        replay: [],
        explanation: 'loop',
      })),
    };
    const layout = layoutMaze(looped);
    const markers = layout.markers.filter((marker) => marker.kind === 'intentional-loop');

    // v0 and v1 are drawn so the ward can wrap a real ring; all three findings still count as one.
    expect(markers).toHaveLength(1);
    expect(markers[0]?.count).toBe(3);
    expect(markers[0]?.label).toContain('×3');
    expect(markers[0]?.title).toContain('3 loops with a way out');
    expect(layout.summary).toContain('3 loops with a way out');
  });

  it('connects two variants of the same room when a key changes the focusable set', () => {
    const trace = groupedTrace({
      url: '/checkout/',
      dialog: null,
      variants: 2,
      nodesPerVariant: 3,
      stepsInVariant: [0, 1],
    });
    const withEnter: Trace = {
      ...trace,
      edges: [...trace.edges, { from: 'v0#0', key: 'Enter', to: 'v1#0' }],
    };
    const layout = layoutMaze(withEnter);
    const room = layout.rooms[0];

    expect(room?.variants).toHaveLength(2);
    expect(layout.connectors).toHaveLength(1);
    expect(layout.connectors[0]?.from).toBe('v0#0');
    expect(layout.connectors[0]?.to).toBe('v1#0');
    expect(layout.connectors[0]?.title).toContain('Enter');
  });

  it('routes variant handoffs through the gaps, never across a sibling tile', () => {
    const trace = groupedTrace({
      url: '/checkout/',
      dialog: null,
      variants: 2,
      nodesPerVariant: 4,
      stepsInVariant: [0, 1],
    });
    const withEnter: Trace = { ...trace, edges: [...trace.edges, { from: 'v0#3', key: 'Enter', to: 'v1#0' }] };
    const layout = layoutMaze(withEnter);
    const connector = layout.connectors[0];
    expect(connector).toBeDefined();
    if (connector === undefined) return;

    // Sample every 2 units along the orthogonal path (M/V/H only) and fail if it lands in a tile.
    const commands = connector.d.match(/[MVH][^MVH]*/g) ?? [];
    const points: { x: number; y: number }[] = [];
    let x = 0;
    let y = 0;
    for (const command of commands) {
      const numbers = (command.slice(1).match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
      if (command.startsWith('M')) {
        x = numbers[0] ?? 0;
        y = numbers[1] ?? 0;
        points.push({ x, y });
      } else if (command.startsWith('H')) {
        const target = numbers[0] ?? x;
        const step = target > x ? 2 : -2;
        for (let cx = x; step > 0 ? cx < target : cx > target; cx += step) points.push({ x: cx, y });
        x = target;
      } else if (command.startsWith('V')) {
        const target = numbers[0] ?? y;
        const step = target > y ? 2 : -2;
        for (let cy = y; step > 0 ? cy < target : cy > target; cy += step) points.push({ x, y: cy });
        y = target;
      }
    }

    const room = layout.rooms[0];
    expect(room).toBeDefined();
    const collisions = points.filter((point) =>
      (room?.tiles ?? []).some(
        (tile) =>
          point.x > tile.x + 1 &&
          point.x < tile.x + tile.w - 1 &&
          point.y > tile.y + 1 &&
          point.y < tile.y + tile.h - 1,
      ),
    );
    expect(collisions, `connector ${connector.d} crosses ${collisions.length} tile sample(s)`).toHaveLength(0);
  });

  it('keeps every badge and the folded row clear of the tiles in a multi-variant room', () => {
    const trace = groupedTrace({
      url: '/checkout/',
      dialog: null,
      variants: 4,
      nodesPerVariant: 5,
      stepsInVariant: [0, 1],
    });
    const looped: Trace = {
      ...trace,
      findings: [
        {
          kind: 'intentional-loop',
          nodes: ['v0#0', 'v0#1'],
          container: null,
          replay: [],
          explanation: 'loop',
        },
      ],
    };
    const layout = layoutMaze(looped);
    const room = layout.rooms[0];
    expect(room).toBeDefined();
    if (room === undefined) return;

    const tileBottom = Math.max(...room.tiles.map((tile) => tile.y + tile.h));
    const markers = layout.markers.filter((marker) => marker.room === room.macro);
    const foldedTop = room.y + room.h - ROOM_PAD - BADGE_H + 2;

    for (const marker of markers) {
      expect(marker.y, 'a badge must start below the last tile').toBeGreaterThanOrEqual(tileBottom);
    }
    expect(foldedTop).toBeGreaterThanOrEqual(tileBottom);
    expect(room.y + room.h).toBeGreaterThan(foldedTop);
  });

  it('stays deterministic and fast: 100 nodes in under 50 ms', () => {
    const nodes: Trace['nodes'] = {};
    const macros: Trace['macros'] = {};
    const edges: Edge[] = [];
    for (let macro = 0; macro < 20; macro += 1) {
      const id = `m${macro % 5}`;
      macros[id] = {
        url: `/screen-${macro % 3}/`,
        openDialogs: macro % 2 === 0 ? ['Join the Coven'] : [],
        expanded: [],
        focusableHash: `${id}-${macro}`,
      };
      for (let index = 0; index < 5; index += 1) {
        const node = `${id}-${macro}#${index}`;
        nodes[node] = {
          macro: `${id}-${macro}`,
          focus: {
            selector: `#${node}`,
            role: 'button',
            name: `Control ${macro}.${index}`,
            tag: 'button',
            inDialog: null,
            rect: null,
            visibleFocus: true,
            isBody: false,
          },
        };
        if (index > 0) edges.push({ from: `${id}-${macro}#${index - 1}`, key: 'Tab', to: node });
      }
    }
    const trace = makeTrace({ nodes, macros, edges });
    expect(Object.keys(trace.nodes)).toHaveLength(100);

    const started = performance.now();
    const layout = layoutMaze(trace);
    const elapsed = performance.now() - started;

    expect(layout.tiles.size).toBeGreaterThan(0);
    expect(elapsed, `layoutMaze took ${elapsed.toFixed(1)} ms for 100 nodes`).toBeLessThan(50);
  });
});

describe('blocked findings repeat the recorded evidence (G-30)', () => {
  it('states the outcome and the goal, and reports the trap separately', () => {
    const text = blockedText(sample);

    expect(text.label).toBe('Goal not reached');
    expect(text.label2).toBe('‘Order placed’ never appeared');
    // The finding's own sentence, not a guess about which element is to blame.
    expect(text.title).toContain('never appears');
    expect(text.title).toContain('places reached');
    expect(text.title).toContain('Separately, a keyboard trap was observed');
    expect(text.title).toContain('no key leaves it');
  });

  it('never infers a tag defect from a name that resembles the goal', () => {
    // A focusable <main aria-label="Order placed"> would match a name heuristic while the real
    // failure is that the text is not visible, so the badge must not claim "<div>, not a button".
    const trace = JSON.parse(JSON.stringify(sample)) as Trace;
    trace.task.goal = { type: 'textVisible', text: 'Place order' };
    trace.nodes['5544bfb9#1']!.focus.name = 'Place order';
    trace.nodes['5544bfb9#1']!.focus.tag = 'div';
    trace.nodes['5544bfb9#1']!.focus.role = null;

    const text = blockedText(trace);

    expect(text.label).toBe('Goal not reached');
    expect(text.label2).toBe('‘Place order’ never appeared');
    expect(text.title).not.toContain('not a button');
    expect(text.title).not.toContain('<div>');
  });

  it('keeps to the finding alone when no trap was recorded', () => {
    const trace = JSON.parse(JSON.stringify(sample)) as Trace;
    trace.findings = trace.findings.filter((finding) => finding.kind !== 'trap');

    const text = blockedText(trace);

    expect(text.label).toBe('Goal not reached');
    expect(text.label2).toBe('‘Order placed’ never appeared');
    expect(text.title).not.toContain('Separately');
  });

  it('speaks in the predicate own terms for a URL goal', () => {
    const trace = JSON.parse(JSON.stringify(sample)) as Trace;
    trace.task.goal = { type: 'urlMatches', pattern: 'confirmation' };

    expect(blockedText(trace).label2).toBe('no reachable page matched ‘confirmation’');
  });
});

describe('tile labels never cut a name off (G-30)', () => {
  it('draws the longest recorded name in full and grows the tile instead', () => {
    // Resolved from the freshly recorded golden rather than pinned: re-recording changed this
    // label once already, and a test that hard-codes it fails for the wrong reason.
    const confirmation = Object.entries(fixedGolden.nodes).find(
      ([, entry]) => entry.focus.selector === '#confirmation',
    );
    expect(confirmation, 'the fixed golden trace records #confirmation').toBeDefined();
    const [nodeId, entry] = confirmation!;
    const recorded = entry.focus.name.replace(/\s+/g, ' ').trim();

    const tile = layoutMaze(fixedGolden).tiles.get(nodeId);

    expect(tile?.labelLines.join(' ')).toBe(recorded);
    expect(tile?.labelLines.join(' ')).not.toContain('…');
    expect(tile?.h, 'the tile grows to hold every line').toBeGreaterThan(TILE_H);
  });

  it('wraps a long name with no ellipsis at all', () => {
    const lines = wrapLabel('Gift-wrap in cobwebs (+2 galleons)', 17, 3);

    expect(lines).toEqual(['Gift-wrap in', 'cobwebs (+2', 'galleons)']);
    expect(lines.join(' ')).toBe('Gift-wrap in cobwebs (+2 galleons)');
  });
});
