import { describe, expect, it } from 'vitest';
import type { Edge, NodeId, Trace } from '@tabquest/core';
import { findStartNode, layoutMaze, nodeAtStep, orderMacros, ringOrder, ROOM_PAD, trailNodes } from './layout';

import sampleJson from '../../../../traces/sample/cursed.sample.trace.json';
// The fixture predates the generated types: `key` widens to string in JSON inference.
const sample = sampleJson as unknown as Trace;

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
    expect(layout.summary).toContain('8 focus positions');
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
      macros[id] = { url: '/', openDialogs: [], expanded: [], focusableHash: id };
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
    // The grid stays wide rather than tall so it fits a 1280×720 pane; the viewBox scales it down.
    expect(layout.width).toBeLessThan(1700);
    expect(layout.height).toBeLessThan(1200);
  });
});
