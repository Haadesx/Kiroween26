// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Trace } from '@tabquest/core';
import { Maze } from './Maze';
import { countFocusStops, layoutMaze, ROOM_PAD, type MazeView, type Rect } from './layout';
import { Findings } from '../app/Findings';
import { invisibleFocusNodes } from '../trace/invisibleFocus';

import cursedJson from '../../../../traces/golden/cursed-checkout.trace.json';
import hauntedJson from '../../../../traces/golden/haunted-settings.trace.json';

// G-74: the judge-review items, pinned against the traces CI recorded rather than hand-made ones.
const cursed = cursedJson as unknown as Trace;
const haunted = hauntedJson as unknown as Trace;

afterEach(cleanup);

function roomMeta(room: Element): string {
  // The second <text> of a room is its "Page · N focus stops" line.
  return room.querySelectorAll(':scope > text')[1]?.textContent ?? '';
}

function room(label: string): Element {
  const found = screen.getByTestId('maze-svg').querySelector(`[data-testid="maze-room"][data-label="${label}"]`);
  if (found === null) throw new Error(`no maze room labelled "${label}"`);
  return found;
}

describe('Haunted Settings: the warded dialog draws its focus stops (G-74 b)', () => {
  for (const view of ['replay', 'full'] as const satisfies readonly MazeView[]) {
    it(`lays out the "Choose your familiar" ring the replay never entered (${view} view)`, () => {
      const layout = layoutMaze(haunted, view);
      const dialog = layout.rooms.find((entry) => entry.dialog === 'Choose your familiar');
      expect(dialog).toBeDefined();
      if (dialog === undefined) return;

      expect(dialog.tiles.map((tile) => tile.node)).toEqual(['8a19a18c#0', '8a19a18c#1', '8a19a18c#2']);
      expect(countFocusStops(dialog.tiles)).toEqual({ stops: 3, offLoop: 0 });
      // The warded circle goes round those tiles, so the loop finding has something to stand on.
      const ward = layout.markers.find((marker) => marker.kind === 'intentional-loop');
      expect(ward?.ellipse).toBeDefined();
    });
  }

  it('reads "Dialog · 3 focus stops" in the collapsed map, never 0', () => {
    render(<Maze trace={haunted} step={0} reducedMotion />);
    const dialog = room('Choose your familiar');

    expect(roomMeta(dialog)).toBe('Dialog · 3 focus stops');
    expect(dialog.querySelectorAll('[data-testid="maze-tile"]')).toHaveLength(3);
  });
});

describe('room headers count real focus stops only (G-74 e)', () => {
  it('Haunted Settings page: 7 Tab stops, without the page start or the 2 positions off the Tab loop', () => {
    render(<Maze trace={haunted} step={0} reducedMotion />);
    const page = room('Page');

    // Ten tiles are drawn: body, seven Tab stops, the skip-link target region and the saved state.
    expect(page.querySelectorAll('[data-testid="maze-tile"]')).toHaveLength(10);
    expect(roomMeta(page)).toBe('Page · 7 focus stops');
    expect(page.querySelector(':scope > title')?.textContent).toBe(
      'Room "Page" (page): 7 focus stops, plus 2 focus positions not on the Tab loop, and the page start.',
    );
  });

  it('Cursed Checkout page: the body and the off-loop region are not counted', () => {
    render(<Maze trace={cursed} step={0} reducedMotion />);
    const page = room('Page');
    const tiles = Array.from(page.querySelectorAll('[data-testid="maze-tile"]'));
    const layout = layoutMaze(cursed, 'replay');
    const drawn = layout.rooms.find((entry) => entry.label === 'Page')?.tiles ?? [];

    expect(tiles).toHaveLength(8);
    expect(drawn.filter((tile) => tile.isBody)).toHaveLength(1);
    expect(drawn.filter((tile) => tile.leftover && !tile.isBody).map((tile) => tile.role)).toEqual(['region']);
    expect(roomMeta(page)).toBe('Page · 6 focus stops');
  });
});

describe('focus-indicator count agrees between the findings and the maze (G-74 d)', () => {
  function findingsCount(): number {
    const text = screen.getByTestId('invisible-focus-summary').textContent ?? '';
    return Number(/^(\d+) controls? shows? no visible focus indicator/.exec(text)?.[1]);
  }

  function mazeCounts(): number[] {
    const svg = screen.getByTestId('maze-svg');
    const titles = [
      svg.querySelector('#maze-title')?.textContent ?? '',
      ...Array.from(svg.querySelectorAll('[data-testid="maze-room"] > title'), (title) => title.textContent ?? ''),
    ];
    return titles.flatMap((title) => {
      const match = /(\d+) controls? with no visible focus indicator/.exec(title);
      return match === null ? [] : [Number(match[1])];
    });
  }

  it('says 1 control on the Cursed Checkout trace in both places, collapsed and full graph', () => {
    // The gift-wrap checkbox was recorded in four DOM states: four nodes, one control.
    expect(invisibleFocusNodes(cursed)).toHaveLength(1);
    render(
      <>
        <Findings trace={cursed} onJumpToStep={vi.fn()} />
        <Maze trace={cursed} step={0} reducedMotion />
      </>,
    );

    expect(findingsCount()).toBe(1);
    const collapsed = mazeCounts();
    expect(collapsed.length).toBeGreaterThan(0);
    expect(new Set(collapsed)).toEqual(new Set([1]));

    fireEvent.click(screen.getByTestId('maze-full-graph-toggle'));
    // The full graph draws the checkbox twice (two Page variants); it is still one control.
    expect(screen.getAllByTestId('maze-tile').filter((tile) => tile.getAttribute('data-ghost') === 'true')).toHaveLength(2);
    expect(new Set(mazeCounts())).toEqual(new Set([1]));
  });
});

describe('Cursed Checkout: the Goal unreachable tombstone sits beside the visited rooms (G-74 a)', () => {
  const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  for (const view of ['replay', 'full'] as const satisfies readonly MazeView[]) {
    it(`stands in free space, clear of every room and tile (${view} view)`, () => {
      const layout = layoutMaze(cursed, view);
      const blocked = layout.markers.find((marker) => marker.kind === 'blocked');
      expect(blocked).toBeDefined();
      if (blocked === undefined) return;

      for (const entry of layout.rooms) expect(overlaps(blocked, entry), `overlaps room ${entry.label}`).toBe(false);
      expect(blocked.x).toBeGreaterThanOrEqual(0);
      expect(blocked.x + blocked.w).toBeLessThanOrEqual(layout.width);
      expect(blocked.y + blocked.h).toBeLessThanOrEqual(layout.height);
    });
  }

  it('is level with the start room tiles, not below the start room', () => {
    const layout = layoutMaze(cursed, 'replay');
    const blocked = layout.markers.find((marker) => marker.kind === 'blocked');
    const start = layout.rooms.find((entry) => entry.macro === blocked?.room);
    if (blocked === undefined || start === undefined) throw new Error('no blocked marker or start room');

    const lastTileBottom = Math.max(...start.tiles.map((tile) => tile.y + tile.h));
    expect(blocked.y + blocked.h).toBeLessThanOrEqual(lastTileBottom);
    // The wisp's step-1 tile (Checkout) and the tombstone fit in one 547 px map window together
    // (76vh of a 720 px window), so neither needs a scroll to see the other.
    const checkout = start.tiles.find((tile) => tile.name === 'Checkout');
    if (checkout === undefined) throw new Error('no Checkout tile');
    const span = Math.max(checkout.y + checkout.h, blocked.y + blocked.h) - Math.min(checkout.y, blocked.y);
    expect(span).toBeLessThan(547 - 2 * 36);
  });

  it('lays the collapsed map out from what it draws, so the start room keeps no blank space', () => {
    const replay = layoutMaze(cursed, 'replay');
    const full = layoutMaze(cursed, 'full');
    const replayPage = replay.rooms.find((entry) => entry.label === 'Page');
    const fullPage = full.rooms.find((entry) => entry.label === 'Page');
    if (replayPage === undefined || fullPage === undefined) throw new Error('no Page room');

    expect(replayPage.variants).toHaveLength(1);
    expect(fullPage.variants).toHaveLength(2);
    // The full graph's second Page variant made the room ~1300 units tall; collapsed, it is not.
    const lastTile = Math.max(...replayPage.tiles.map((tile) => tile.y + tile.h));
    expect(replayPage.y + replayPage.h - lastTile).toBeLessThanOrEqual(ROOM_PAD);
    expect(replay.height).toBeLessThan(800);
    expect(replay.height).toBeLessThan(full.height);
  });
});
