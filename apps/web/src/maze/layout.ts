import type { FindingKind, FocusSnapshot, Key, MacroId, NodeId, Trace } from '@tabquest/core';

/**
 * Deterministic geometry for the haunted maze (G-22). Pure: same trace in, same coordinates out.
 * Nothing here measures the DOM or uses randomness, so a layout snapshot is a real regression test.
 *
 * Coordinates are the SVG viewBox's user units. The component never sets width/height attributes,
 * so the drawing scales to its pane while the room grid stays legible at the 1280×720 demo size.
 */

export const TILE_W = 96;
export const TILE_H = 64;
export const TILE_GAP = 16;
/** A corridor wraps after four tiles; more than that and a label stops being readable. */
export const MAX_TILE_COLS = 3;
export const ROOM_PAD = 16;
export const ROOM_HEADER = 36;
export const ROOM_GAP = 30;
export const MARGIN = 20;
export const BADGE_H = 24;
export const BADGE_GAP = 8;
export const MAX_ROOM_COLS = 3;
export const MIN_ROOM_W = 260;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TileLayout extends Rect {
  node: NodeId;
  focusIndex: number;
  /** True when the node is not reachable by following Tab edges from the ring's first tile. */
  leftover: boolean;
  isBody: boolean;
  name: string;
  role: string;
  /** Visually truncated; the full text lives in `title` and the trace list. */
  label: string;
  meta: string;
  title: string;
}

export interface RoomLayout extends Rect {
  macro: MacroId;
  /** The open dialog's name, or "Page". */
  label: string;
  dialog: string | null;
  tiles: TileLayout[];
  /** True when the last Tab in the ring leads back to the first tile. */
  closesRing: boolean;
  kinds: FindingKind[];
}

export interface ConnectorLayout {
  from: NodeId;
  to: NodeId;
  keys: Key[];
  /** Short glyph text for the passage, e.g. "⏎" — the full keys are in `title`. */
  label: string;
  title: string;
  d: string;
  glyphX: number;
  glyphY: number;
  glyphW: number;
}

export interface MarkerLayout extends Rect {
  kind: FindingKind;
  room: MacroId;
  label: string;
  title: string;
  /** Warded circle for `intentional-loop`. */
  ellipse?: { cx: number; cy: number; rx: number; ry: number };
  /** Fog patch for `focus-lost`. */
  fog?: { cx: number; cy: number; rx: number; ry: number };
  /** Exit door for `completed`. */
  door?: Rect;
  /** Lantern-lit path for `completed`. */
  path?: string;
}

export interface MazeLayout {
  width: number;
  height: number;
  startNode: NodeId | null;
  rooms: RoomLayout[];
  connectors: ConnectorLayout[];
  markers: MarkerLayout[];
  /** Tile lookup for the wisp and the trail, keyed by NodeId. */
  tiles: Map<NodeId, TileLayout>;
  summary: string;
}

const FINDING_LABEL: Record<FindingKind, string> = {
  trap: 'No keyboard exit',
  'intentional-loop': 'Warded loop — Esc door',
  blocked: 'Blocked: goal not keyboard-reachable',
  completed: 'Completed: lantern path to the exit',
  'focus-lost': 'Focus lost: no visible focus',
};

const FINDING_TITLE: Record<FindingKind, (room: string, dialog: string | null) => string> = {
  trap: (room, dialog) =>
    `Keyboard trap in room "${room}": no keyboard exit from ${dialog ? `dialog "${dialog}"` : 'the page ring'}.`,
  'intentional-loop': (room) =>
    `Warded loop in room "${room}": focus cycles on purpose and an Esc door leaves it, so it is not a trap.`,
  blocked: (room) => `Blocked goal: the tombstone marks room "${room}" where the keyboard route starts.`,
  completed: (room) => `Completed: a lantern-lit path reaches the exit door in room "${room}".`,
  'focus-lost': (room) => `Focus lost: the fog patch in room "${room}" covers the node where the body has focus.`,
};

const FINDING_NOUN: Record<FindingKind, readonly [string, string]> = {
  trap: ['keyboard trap', 'keyboard traps'],
  blocked: ['blocked goal', 'blocked goals'],
  'intentional-loop': ['warded loop', 'warded loops'],
  completed: ['completed task', 'completed tasks'],
  'focus-lost': ['lost-focus patch', 'lost-focus patches'],
};

const KEY_GLYPH: Record<Key, string> = {
  Tab: 'Tab',
  'Shift+Tab': '⇧Tab',
  Enter: '⏎',
  Space: '␣',
  Escape: 'Esc',
};

const KEY_SHORT: Record<Key, string> = {
  Tab: 'Tab',
  'Shift+Tab': '⇧Tab',
  Enter: 'Enter',
  Space: 'Space',
  Escape: 'Esc',
};

const KEY_NAME: Record<Key, string> = {
  Tab: 'Tab',
  'Shift+Tab': 'Shift+Tab',
  Enter: 'Enter',
  Space: 'Space',
  Escape: 'Escape',
};

interface RoomPlan {
  macro: MacroId;
  label: string;
  dialog: string | null;
  order: { node: NodeId; leftover: boolean }[];
  badges: number;
  cols: number;
  rows: number;
  contentW: number;
  tilesH: number;
  width: number;
  height: number;
}

function focusIndex(node: NodeId): number {
  const hash = node.lastIndexOf('#');
  if (hash < 0) return Number.MAX_SAFE_INTEGER;
  const parsed = Number.parseInt(node.slice(hash + 1), 10);
  return Number.isNaN(parsed) ? Number.MAX_SAFE_INTEGER : parsed;
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function largest(values: readonly number[]): number {
  return values.reduce((best, value) => Math.max(best, value), 0);
}

/** One-line label for a tile: full text stays in `<title>` and in the trace list. */
export function truncate(value: string, limit: number): string {
  const collapsed = value.replace(/\s+/g, ' ').trim();
  if (collapsed.length <= limit) return collapsed;
  return `${collapsed.slice(0, limit - 1).trimEnd()}…`;
}

function nodesOfMacro(trace: Trace, macro: MacroId): NodeId[] {
  return Object.keys(trace.nodes)
    .filter((node) => trace.nodes[node]?.macro === macro)
    .sort((a, b) => focusIndex(a) - focusIndex(b) || a.localeCompare(b));
}

function tileText(focus: FocusSnapshot, dialog: string | null, leftover: boolean) {
  const name = focus.isBody ? 'Page start' : focus.name || focus.tag;
  const role = focus.isBody ? 'body' : (focus.role ?? focus.tag);
  const label = truncate(name, 12);
  const meta = truncate(role, 14);
  const title = [
    focus.isBody ? 'Page start (body has focus)' : `${focus.name || focus.tag} — ${role}`,
    dialog === null ? null : `in dialog "${dialog}"`,
    leftover ? 'not on the Tab ring' : null,
  ]
    .filter((part): part is string => part !== null)
    .join(', ');
  return { name, role, label, meta, title, isBody: focus.isBody };
}

/** The node focus stands on before the first press: the source of the edge that recorded step 1. */
export function findStartNode(trace: Trace): NodeId | null {
  const first = trace.steps[0];
  if (first !== undefined) {
    const edge = trace.edges.find((candidate) => candidate.to === first.node && candidate.key === first.key);
    if (edge !== undefined && trace.nodes[edge.from] !== undefined) return edge.from;
    if (trace.nodes[first.node] !== undefined) return first.node;
  }
  const firstNode = Object.keys(trace.nodes)
    .sort((a, b) => focusIndex(a) - focusIndex(b) || a.localeCompare(b))
    .at(0);
  return firstNode ?? null;
}

/** Node focus stands on after `step` presses; 0 means before the first press (the start node). */
export function nodeAtStep(trace: Trace, step: number): NodeId | null {
  const start = findStartNode(trace);
  if (step <= 0 || trace.steps.length === 0) return start;
  const index = Math.min(step, trace.steps.length) - 1;
  const record = trace.steps[index];
  if (record !== undefined && trace.nodes[record.node] !== undefined) return record.node;
  return start;
}

/** Nodes visited by the presses before `step`, oldest first; they leave the faint trail. */
export function trailNodes(trace: Trace, step: number): NodeId[] {
  if (step <= 0) return [];
  const last = Math.min(step, trace.steps.length + 1) - 1;
  const nodes: NodeId[] = [];
  for (let index = 0; index < last; index += 1) {
    const record = trace.steps[index];
    if (record !== undefined && trace.nodes[record.node] !== undefined) nodes.push(record.node);
  }
  return nodes;
}

/**
 * Ring order: start at the lowest focus index and follow Tab edges, then append anything the ring
 * never reached in index order. Shift+Tab is the same ring backwards, so it needs no extra work.
 */
export function ringOrder(trace: Trace, macro: MacroId): { node: NodeId; leftover: boolean }[] {
  const nodes = nodesOfMacro(trace, macro);
  const inRoom = new Set(nodes);
  const tabOut = new Map<NodeId, NodeId>();
  for (const edge of trace.edges) {
    if (edge.key !== 'Tab' || !inRoom.has(edge.from) || !inRoom.has(edge.to)) continue;
    if (!tabOut.has(edge.from)) tabOut.set(edge.from, edge.to);
  }

  const ordered: { node: NodeId; leftover: boolean }[] = [];
  const seen = new Set<NodeId>();
  let current = nodes.at(0);
  while (current !== undefined && !seen.has(current)) {
    seen.add(current);
    ordered.push({ node: current, leftover: false });
    const next = tabOut.get(current);
    current = next !== undefined && !seen.has(next) ? next : undefined;
  }
  for (const node of nodes) {
    if (!seen.has(node)) ordered.push({ node, leftover: true });
  }
  return ordered;
}

/**
 * Rooms in BFS order from the start node's macro so the story reads left→right; macros the trace
 * never connected follow in focus-index order. Macros with no recorded nodes are not drawn.
 */
export function orderMacros(trace: Trace, startNode: NodeId | null): MacroId[] {
  const withNodes: MacroId[] = [];
  for (const node of Object.keys(trace.nodes)) {
    const macro = trace.nodes[node]?.macro;
    if (macro !== undefined && !withNodes.includes(macro)) withNodes.push(macro);
  }
  const firstIndex = (macro: MacroId): number => {
    const first = nodesOfMacro(trace, macro).at(0);
    return first === undefined ? Number.MAX_SAFE_INTEGER : focusIndex(first);
  };
  const byIndex = [...withNodes].sort((a, b) => firstIndex(a) - firstIndex(b) || a.localeCompare(b));
  const startMacro = startNode === null ? undefined : trace.nodes[startNode]?.macro;
  const seed = startMacro !== undefined && withNodes.includes(startMacro) ? startMacro : byIndex.at(0);

  const ordered: MacroId[] = [];
  const queue: MacroId[] = seed === undefined ? [] : [seed];
  while (queue.length > 0) {
    const macro = queue.shift();
    if (macro === undefined || ordered.includes(macro)) continue;
    ordered.push(macro);
    for (const edge of trace.edges) {
      const fromMacro = trace.nodes[edge.from]?.macro;
      const toMacro = trace.nodes[edge.to]?.macro;
      if (fromMacro !== macro || toMacro === undefined || toMacro === macro) continue;
      if (!ordered.includes(toMacro)) queue.push(toMacro);
    }
  }
  for (const macro of byIndex) {
    if (!ordered.includes(macro)) ordered.push(macro);
  }
  return ordered;
}

function dialogOf(trace: Trace, macro: MacroId): string | null {
  const signature = trace.macros[macro];
  const fromSignature = signature?.openDialogs.at(0);
  if (fromSignature !== undefined) return fromSignature;
  for (const node of nodesOfMacro(trace, macro)) {
    const dialog = trace.nodes[node]?.focus.inDialog;
    if (dialog !== null && dialog !== undefined) return dialog;
  }
  return null;
}

/** Connectors leave a room through the gap between rooms, never across a tile. */
function connectorGeometry(
  fromRoom: Rect,
  fromTile: Rect,
  toRoom: Rect,
  toTile: Rect,
): { d: string; glyphX: number; glyphY: number } {
  const fromX = fromTile.x + fromTile.w / 2;
  const fromY = fromTile.y + fromTile.h / 2;
  const toX = toTile.x + toTile.w / 2;
  const toY = toTile.y + toTile.h / 2;

  if (Math.abs(fromRoom.y - toRoom.y) < 1) {
    const goingRight = toRoom.x > fromRoom.x;
    const startX = goingRight ? fromRoom.x + fromRoom.w : fromRoom.x;
    const endX = goingRight ? toRoom.x : toRoom.x + toRoom.w;
    const gapX = (startX + endX) / 2;
    return { d: `M${startX} ${fromY} H${gapX} V${toY} H${endX}`, glyphX: gapX, glyphY: (fromY + toY) / 2 };
  }

  const goingDown = toRoom.y > fromRoom.y;
  const startY = goingDown ? fromRoom.y + fromRoom.h : fromRoom.y;
  const endY = goingDown ? toRoom.y : toRoom.y + toRoom.h;
  const gapY = (startY + endY) / 2;
  return { d: `M${fromX} ${startY} V${gapY} H${toX} V${endY}`, glyphX: (fromX + toX) / 2, glyphY: gapY };
}

function summaryOf(trace: Trace, rooms: RoomLayout[], markers: MarkerLayout[]): string {
  const tileCount = rooms.reduce((total, room) => total + room.tiles.length, 0);
  const counts = new Map<FindingKind, number>();
  for (const marker of markers) counts.set(marker.kind, (counts.get(marker.kind) ?? 0) + 1);
  const findings =
    counts.size === 0
      ? 'no findings'
      : [...counts.entries()]
          .map(([kind, count]) => {
            const [one, many] = FINDING_NOUN[kind];
            return `${count} ${count === 1 ? one : many}`;
          })
          .join(', ');
  const roomWord = rooms.length === 1 ? 'room' : 'rooms';
  const tileWord = tileCount === 1 ? 'focus position' : 'focus positions';
  return `Haunted maze for “${trace.task.title}”: ${rooms.length} ${roomWord}, ${tileCount} ${tileWord}, ${findings}.`;
}

export function layoutMaze(trace: Trace): MazeLayout {
  const startNode = findStartNode(trace);
  const macros = orderMacros(trace, startNode);

  const usedLabels = new Map<string, number>();
  const plans: RoomPlan[] = macros.map((macro) => {
    const dialog = dialogOf(trace, macro);
    const base = dialog ?? 'Page';
    const seen = (usedLabels.get(base) ?? 0) + 1;
    usedLabels.set(base, seen);
    return {
      macro,
      label: seen === 1 ? base : `${base} (${seen})`,
      dialog,
      order: ringOrder(trace, macro),
      badges: 0,
      cols: 1,
      rows: 1,
      contentW: TILE_W,
      tilesH: TILE_H,
      width: MIN_ROOM_W,
      height: 0,
    };
  });

  // Findings get one badge in the room of their first recorded node. Anything pointing at a node
  // the trace never recorded is left to the text findings panel rather than floating in mid-air.
  const pending: { kind: FindingKind; primary: NodeId; roomIndex: number }[] = [];
  for (const finding of trace.findings) {
    const primary = finding.nodes.find((node) => trace.nodes[node] !== undefined);
    if (primary === undefined) continue;
    const macro = trace.nodes[primary]?.macro;
    const roomIndex = plans.findIndex((plan) => plan.macro === macro);
    if (roomIndex < 0) continue;
    pending.push({ kind: finding.kind, primary, roomIndex });
    const plan = plans[roomIndex];
    if (plan !== undefined) plan.badges += 1;
  }

  for (const plan of plans) {
    const count = plan.order.length;
    plan.cols = Math.min(MAX_TILE_COLS, Math.max(1, count));
    plan.rows = Math.max(1, Math.ceil(count / MAX_TILE_COLS));
    plan.contentW = plan.cols * TILE_W + Math.max(0, plan.cols - 1) * TILE_GAP;
    plan.tilesH = plan.rows * TILE_H + Math.max(0, plan.rows - 1) * TILE_GAP;
    plan.width = Math.max(MIN_ROOM_W, ROOM_PAD * 2 + plan.contentW);
    plan.height = ROOM_PAD * 2 + ROOM_HEADER + plan.tilesH + (plan.badges > 0 ? BADGE_GAP + plan.badges * BADGE_H : 0);
  }

  const gridCols = Math.min(MAX_ROOM_COLS, Math.max(1, Math.ceil(Math.sqrt(plans.length))));
  const gridRows = Math.max(1, Math.ceil(plans.length / gridCols));
  const colWidths = Array.from({ length: gridCols }, (_, column) =>
    largest(plans.filter((_, index) => index % gridCols === column).map((plan) => plan.width)),
  );
  const rowHeights = Array.from({ length: gridRows }, (_, row) =>
    largest(plans.filter((_, index) => Math.floor(index / gridCols) === row).map((plan) => plan.height)),
  );

  const colX: number[] = [];
  let cursorX = MARGIN;
  for (const width of colWidths) {
    colX.push(cursorX);
    cursorX += width + ROOM_GAP;
  }
  const rowY: number[] = [];
  let cursorY = MARGIN;
  for (const height of rowHeights) {
    rowY.push(cursorY);
    cursorY += height + ROOM_GAP;
  }

  const rooms: RoomLayout[] = [];
  const tiles = new Map<NodeId, TileLayout>();

  plans.forEach((plan, index) => {
    const column = index % gridCols;
    const row = Math.floor(index / gridCols);
    const room: RoomLayout = {
      macro: plan.macro,
      label: plan.label,
      dialog: plan.dialog,
      x: colX[column] ?? MARGIN,
      y: rowY[row] ?? MARGIN,
      w: plan.width,
      h: plan.height,
      tiles: [],
      closesRing: false,
      kinds: [],
    };

    const tilesTop = room.y + ROOM_PAD + ROOM_HEADER;
    plan.order.forEach((entry, tileIndex) => {
      const focus = trace.nodes[entry.node]?.focus;
      if (focus === undefined) return;
      const text = tileText(focus, plan.dialog, entry.leftover);
      const tileColumn = tileIndex % MAX_TILE_COLS;
      const tileRow = Math.floor(tileIndex / MAX_TILE_COLS);
      const tile: TileLayout = {
        node: entry.node,
        x: room.x + ROOM_PAD + tileColumn * (TILE_W + TILE_GAP),
        y: tilesTop + tileRow * (TILE_H + TILE_GAP),
        w: TILE_W,
        h: TILE_H,
        focusIndex: focusIndex(entry.node),
        leftover: entry.leftover,
        ...text,
      };
      room.tiles.push(tile);
      tiles.set(tile.node, tile);
    });

    const last = plan.order.at(-1);
    const first = plan.order.at(0);
    room.closesRing =
      last !== undefined &&
      first !== undefined &&
      trace.edges.some((edge) => edge.key === 'Tab' && edge.from === last.node && edge.to === first.node);

    rooms.push(room);
  });

  // Badge strips are bottom-aligned inside their room, in trace order.
  const roomBadgeCount = new Map<number, number>();
  const markers: MarkerLayout[] = pending.map((entry) => {
    const room = rooms[entry.roomIndex];
    const label = FINDING_LABEL[entry.kind];
    const slot = roomBadgeCount.get(entry.roomIndex) ?? 0;
    roomBadgeCount.set(entry.roomIndex, slot + 1);
    const badge: Rect =
      room === undefined
        ? { x: 0, y: 0, w: 0, h: 0 }
        : {
            x: room.x + ROOM_PAD,
            y: room.y + room.h - ROOM_PAD - (plans[entry.roomIndex]?.badges ?? 1) * BADGE_H + slot * BADGE_H,
            w: room.w - ROOM_PAD * 2,
            h: BADGE_H - 2,
          };
    return {
      ...badge,
      kind: entry.kind,
      room: plans[entry.roomIndex]?.macro ?? '',
      label,
      title: FINDING_TITLE[entry.kind](plans[entry.roomIndex]?.label ?? '', plans[entry.roomIndex]?.dialog ?? null),
    };
  });

  // Decorative extras that only exist once tiles are placed.
  markers.forEach((marker, index) => {
    const entry = pending[index];
    const room = rooms.find((candidate) => candidate.macro === marker.room);
    if (entry === undefined || room === undefined) return;
    if (!room.kinds.includes(marker.kind)) room.kinds.push(marker.kind);

    if (marker.kind === 'intentional-loop' && room.tiles.length > 0) {
      const left = Math.min(...room.tiles.map((tile) => tile.x)) - 8;
      const top = Math.min(...room.tiles.map((tile) => tile.y)) - 8;
      const right = Math.max(...room.tiles.map((tile) => tile.x + tile.w)) + 8;
      const bottom = Math.max(...room.tiles.map((tile) => tile.y + tile.h)) + 8;
      marker.ellipse = {
        cx: (left + right) / 2,
        cy: (top + bottom) / 2,
        rx: (right - left) / 2,
        ry: (bottom - top) / 2,
      };
    }

    const primaryTile = tiles.get(entry.primary);

    if (marker.kind === 'focus-lost' && primaryTile !== undefined) {
      marker.fog = {
        cx: primaryTile.x + primaryTile.w / 2,
        cy: primaryTile.y + primaryTile.h / 2,
        rx: primaryTile.w / 2 + 4,
        ry: primaryTile.h / 2 + 4,
      };
    }

    if (marker.kind === 'completed' && primaryTile !== undefined) {
      // The lantern path stays on the goal tile so it can never cut across another room: a lit
      // line along the tile's bottom edge leading into the exit door.
      const doorX = primaryTile.x + primaryTile.w - 16;
      marker.door = { x: doorX, y: primaryTile.y + 10, w: 14, h: 22 };
      marker.path = `M${primaryTile.x + 8} ${primaryTile.y + primaryTile.h - 8} H${doorX - 2}`;
    }
  });

  // Cross-room edges: Enter/Space/Escape that change macro. Same-room Tab results are the corridor.
  const connectors: ConnectorLayout[] = [];
  const grouped = new Map<string, { from: NodeId; to: NodeId; keys: Key[] }>();
  for (const edge of trace.edges) {
    const fromTile = tiles.get(edge.from);
    const toTile = tiles.get(edge.to);
    if (fromTile === undefined || toTile === undefined) continue;
    const fromMacro = trace.nodes[edge.from]?.macro;
    const toMacro = trace.nodes[edge.to]?.macro;
    if (fromMacro === undefined || toMacro === undefined || fromMacro === toMacro) continue;
    const key = `${edge.from}->${edge.to}`;
    const existing = grouped.get(key);
    if (existing === undefined) grouped.set(key, { from: edge.from, to: edge.to, keys: [edge.key] });
    else if (!existing.keys.includes(edge.key)) existing.keys.push(edge.key);
  }

  for (const group of grouped.values()) {
    const fromTile = tiles.get(group.from);
    const toTile = tiles.get(group.to);
    const fromRoom = rooms.find((room) => room.macro === trace.nodes[group.from]?.macro);
    const toRoom = rooms.find((room) => room.macro === trace.nodes[group.to]?.macro);
    if (fromTile === undefined || toTile === undefined || fromRoom === undefined || toRoom === undefined) continue;
    const geometry = connectorGeometry(fromRoom, fromTile, toRoom, toTile);
    // One key reads as a word ("Enter"); a combined edge falls back to glyphs so the pill fits the gap.
    const label =
      group.keys.length === 1 ? KEY_SHORT[group.keys[0] ?? 'Enter'] : group.keys.map((key) => KEY_GLYPH[key]).join(' ');
    connectors.push({
      from: group.from,
      to: group.to,
      keys: group.keys,
      label,
      title: `${group.keys.map((key) => KEY_NAME[key]).join(' or ')}: from "${fromTile.title}" to "${toTile.title}".`,
      d: geometry.d,
      glyphX: geometry.glyphX,
      glyphY: geometry.glyphY,
      glyphW: 18 + label.length * 8,
    });
  }

  const width = plans.length === 0 ? MARGIN * 2 : sum(colWidths) + (gridCols - 1) * ROOM_GAP + MARGIN * 2;
  const height = plans.length === 0 ? MARGIN * 2 : sum(rowHeights) + (gridRows - 1) * ROOM_GAP + MARGIN * 2;

  return {
    width,
    height,
    startNode,
    rooms,
    connectors,
    markers,
    tiles,
    summary: summaryOf(trace, rooms, markers),
  };
}
