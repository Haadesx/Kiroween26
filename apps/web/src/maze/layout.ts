import type { FindingKind, FocusSnapshot, Key, MacroId, NodeId, Trace } from '@tabquest/core';
import { plainExplanation } from '../trace/findings';
import { hasInvisibleFocus, invisibleFocusNodes } from '../trace/invisibleFocus';

/**
 * Deterministic geometry for the haunted maze (G-22, G-30, G-47).
 *
 * Pure: same trace in, same coordinates out. Nothing here measures the DOM or uses randomness, so
 * a layout snapshot is a real regression test.
 *
 * Real recorded traces do not have one macro per screen: every focusable-set change (a modal
 * opening, a control appearing) is its own macro, so a checkout with a promo dialog produced 17
 * macros for three actual screens. Macros that share a URL and the same open dialogs are therefore
 * grouped into ONE room, and each macro inside it becomes a variant sub-corridor. Variants that the
 * replay never visits are folded into a "+N variants" badge, which is what keeps a 87-node trace
 * readable without hiding the tile the wisp is standing on.
 */

export const TILE_W = 132;
/** Height of a tile holding the default three label lines. Long names grow their row, never clip. */
export const TILE_H = 112;
/** Name lines start here, one every TILE_LINE_H, with the role line pinned to the bottom. */
export const TILE_FIRST_LINE = 30;
export const TILE_LINE_H = 15;
export const TILE_META_SPACE = 26;
/** A name wraps at this many characters before the tile's 12 px padding is eaten. */
export const TILE_LABEL_CHARS = 17;
/** Names longer than this many lines are not expected on a real page; the cap keeps a layout finite. */
export const TILE_MAX_LINES = 12;
export const TILE_GAP = 20;
export const TILE_NAME_SIZE = 13;
export const TILE_META_SIZE = 11;
export const ROOM_PAD = 20;
export const ROOM_HEADER = 52;
export const VARIANT_HEADER = 18;
export const ROOM_GAP = 44;
export const MARGIN = 20;
export const BADGE_H = 30;
export const BADGE_GAP = 10;
export const SIGIL_H = 118;
export const MIN_ROOM_W = 300;
export const MAX_ROOM_COLS = 2;
/** Rooms up to this many tiles per variant lay out two across; bigger rings use three. */
export const WRAP_AT_TWO = 6;
/** Variant sub-corridors drawn per room before the rest are folded into a badge. */
export const MAX_VARIANTS_PER_ROOM = 2;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TileLayout extends Rect {
  node: NodeId;
  macro: MacroId;
  focusIndex: number;
  /** True when the node is not reachable by following Tab edges from the ring's first tile. */
  leftover: boolean;
  isBody: boolean;
  /** G-35: focus landed here but the page draws no visible focus indicator. */
  ghost: boolean;
  name: string;
  role: string;
  /** Every line of the name, never ellipsised: the tile grows to fit them. */
  labelLines: string[];
  meta: string;
  title: string;
}

/** One macro's Tab ring, drawn as a sub-corridor of its room. */
export interface RoomVariant extends Rect {
  macro: MacroId;
  /** 1-based position of this variant inside its room, in reading order. */
  index: number;
  tiles: TileLayout[];
  label: string;
  /** True when the replay or a finding stands somewhere in this variant. */
  visited: boolean;
}

export interface RoomLayout extends Rect {
  /** The first drawn variant: a stable id for `data-room` and marker lookup. */
  macro: MacroId;
  /** The open dialog's name, or "Page". */
  label: string;
  dialog: string | null;
  url: string;
  variants: RoomVariant[];
  /** Every drawn tile, in reading order. */
  tiles: TileLayout[];
  kinds: FindingKind[];
  /** Variants folded into the "+N variants" badge. */
  hiddenVariants: number;
  hiddenNodes: number;
  /** Every node folded away, with the same title its tile would have carried. */
  folded: { node: NodeId; title: string }[];
  /** True when the last Tab of a drawn variant leads back to its first tile. */
  closesRing: boolean;
}

export interface FocusStopCount {
  /** Controls on the Tab loop: what a keyboard user actually stops on when pressing Tab. */
  stops: number;
  /** Focus positions reached some other way (Enter on a skip link, a state after activation). */
  offLoop: number;
}

/**
 * The page start (body) is where focus begins, not a stop, and a tile the Tab loop never reaches
 * is not a Tab stop either. Counting either one made "Page · 8 focus stops" untrue (G-74).
 */
export function countFocusStops(tiles: readonly Pick<TileLayout, 'isBody' | 'leftover'>[]): FocusStopCount {
  const controls = tiles.filter((tile) => !tile.isBody);
  const offLoop = controls.filter((tile) => tile.leftover).length;
  return { stops: controls.length - offLoop, offLoop };
}

export function focusStopsPhrase(count: number): string {
  return `${count} ${count === 1 ? 'stop' : 'stops'}`;
}

/** Height a tile needs for `lines` name lines: never less than the default three-line tile. */
export function tileHeightFor(lines: number): number {
  const drawn = Math.max(1, Math.min(lines, TILE_MAX_LINES));
  return Math.max(TILE_H, TILE_FIRST_LINE + (drawn - 1) * TILE_LINE_H + TILE_META_SPACE + 8);
}

export interface ConnectorLayout {
  from: NodeId;
  to: NodeId;
  keys: Key[];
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
  /** The variant the marker points at, when it points at one. */
  variant: MacroId | null;
  /** How many identical findings were folded into this one marker (1 = not folded). */
  count: number;
  /** Primary line of visible text. */
  label: string;
  /** Second, smaller line where a badge needs one (blocked). */
  label2?: string;
  title: string;
  /** Warded circle for `intentional-loop`, drawn around the ring it belongs to. */
  ellipse?: { cx: number; cy: number; rx: number; ry: number };
  /** Fog patch for `focus-lost`. */
  fog?: { cx: number; cy: number; rx: number; ry: number };
  /** Exit door for `completed`. */
  door?: Rect;
  /** Lanterns along the replay tiles that reached the goal, for `completed`. */
  lanterns?: { x: number; y: number }[];
  /** Carved circle-slash rune for `trap`. */
  rune?: { cx: number; cy: number; r: number };
  /** Tombstone slab for `blocked`. */
  stone?: Rect;
  /** Door glyph on the warded circle, labelled with the key that actually leaves. */
  exitDoor?: Rect & { label: string };
}

/**
 * `full` lays out every room the explorer found (Show the whole map). `replay` lays out only what the
 * collapsed map draws: the variants the replay stands in plus the ones a finding points at. Each
 * view gets its own geometry, so a collapsed room is only as tall as what it draws rather than
 * keeping blank space for variants it hides (which pushed the blocked tombstone ~600 px down).
 */
export type MazeView = 'full' | 'replay';

export interface MazeLayout {
  width: number;
  height: number;
  startNode: NodeId | null;
  rooms: RoomLayout[];
  connectors: ConnectorLayout[];
  markers: MarkerLayout[];
  /** Tile lookup for the wisp, the trail and the lanterns, keyed by NodeId. */
  tiles: Map<NodeId, TileLayout>;
  /** Nodes in the order the replay reached them, for the completed lantern path. */
  replayNodes: NodeId[];
  /** Variants folded away across the whole maze. */
  foldedVariants: number;
  /** Rooms the full graph has, whichever view this layout is for. */
  totalRooms: number;
  summary: string;
}

const FINDING_LABEL: Record<FindingKind, string> = {
  trap: 'No keyboard exit',
  // The loop's own label is built from the keys the graph proves can leave it; this is the
  // fallback for a finding the maze cannot pin to an edge.
  'intentional-loop': 'Loop with a way out',
  blocked: 'Goal not reached',
  completed: 'Completed: path to the exit',
  'focus-lost': 'Keyboard lost',
};

const FINDING_LABEL_2: Partial<Record<FindingKind, string>> = {
  blocked: 'no keyboard route from the start',
};

const FINDING_TITLE: Record<FindingKind, (room: string, dialog: string | null, count: number) => string> = {
  trap: (room, dialog, count) =>
    `${count > 1 ? `${count} keyboard traps` : 'Keyboard trap'} in room "${room}": no key gets the keyboard out of ${dialog ? `the “${dialog}” popup` : 'the page'}.`,
  'intentional-loop': (room, _dialog, count) =>
    `${count > 1 ? `${count} loops with a way out` : 'Loop with a way out'} in room "${room}": the keyboard goes round on purpose and a key leaves it, so ${count > 1 ? 'they are' : 'it is'} not a trap.`,
  blocked: (room, _dialog, count) =>
    `${count > 1 ? `${count} goals not reached` : 'Goal not reached'}: the tombstone marks room "${room}" where the keyboard route starts.`,
  completed: (room, _dialog, count) =>
    `Completed: the lanterns mark the replay path to the exit in room "${room}"${count > 1 ? ` (${count} runs)` : ''}.`,
  'focus-lost': (room, _dialog, count) =>
    `${count > 1 ? `${count} lost keyboards` : 'Keyboard lost'}: the fog patch in room "${room}" covers the place where the keyboard is on the page itself.`,
};

const FINDING_NOUN: Record<FindingKind, readonly [string, string]> = {
  trap: ['keyboard trap', 'keyboard traps'],
  blocked: ['goal not reached', 'goals not reached'],
  'intentional-loop': ['loop with a way out', 'loops with a way out'],
  completed: ['completed task', 'completed tasks'],
  'focus-lost': ['lost keyboard', 'lost keyboards'],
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

interface GroupPlan {
  key: string;
  url: string;
  dialog: string | null;
  label: string;
  /** All macros in this group, ordered: step-bearing ones first, then by focus index. */
  variants: { macro: MacroId; visited: boolean; finding: boolean; firstIndex: number }[];
  drawn: { macro: MacroId; visited: boolean }[];
  hiddenVariants: number;
  hiddenNodes: number;
  trapSigil: boolean;
  badges: { kind: FindingKind; height: number; count: number }[];
  /** Space for the "+N more Tab loops" row; only the full view draws it. */
  foldedSpace: number;
  cols: number;
  contentW: number;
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

/** Collapse whitespace; labels are drawn, so tabs and newlines in names become single spaces. */
export function clean(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/** Wraps a focus name to at most `maxLines` lines of `maxChars`, ellipsis only for real overflow. */
export function wrapLabel(value: string, maxChars: number, maxLines = 2): string[] {
  const words = clean(value)
    .split(' ')
    .filter((word) => word.length > 0);
  const lines: string[] = [];
  let index = 0;

  while (index < words.length && lines.length < maxLines) {
    let line = words[index] ?? '';
    index += 1;
    // A single word longer than the line is broken rather than dropped.
    while (line.length > maxChars) {
      lines.push(`${line.slice(0, maxChars - 1)}…`);
      line = line.slice(maxChars - 1);
      if (lines.length === maxLines) break;
    }
    if (lines.length === maxLines) break;
    while (index < words.length) {
      const candidate = `${line} ${words[index]}`;
      if (candidate.length > maxChars) break;
      line = candidate;
      index += 1;
    }
    lines.push(line);
  }

  if (index < words.length && lines.length > 0) {
    const last = lines[lines.length - 1] ?? '';
    lines[lines.length - 1] = `${last.slice(0, Math.max(0, maxChars - 1)).trimEnd()}…`;
  }
  return lines.length === 0 ? ['…'] : lines.slice(0, maxLines);
}

function nodesOfMacro(trace: Trace, macro: MacroId): NodeId[] {
  return Object.keys(trace.nodes)
    .filter((node) => trace.nodes[node]?.macro === macro)
    .sort((a, b) => focusIndex(a) - focusIndex(b) || a.localeCompare(b));
}

function tileText(focus: FocusSnapshot, dialog: string | null, leftover: boolean) {
  // G-35: focus landed on a control the page draws no indicator for. The same predicate as the
  // findings panel's count (invisibleFocus.ts), so a ghost tile and that count never disagree.
  const ghost = hasInvisibleFocus(focus);
  const name = focus.isBody ? 'Page start' : focus.name || focus.tag;
  const role = focus.isBody ? 'body' : (focus.role ?? focus.tag);
  // Wrapped at a fixed width and never ellipsised: an 87-character accessible name is drawn in
  // full and its row grows to fit (tileHeightFor). The tile's height is a function of these lines.
  const labelLines = wrapLabel(name, TILE_LABEL_CHARS, TILE_MAX_LINES);
  const meta = clean(role);
  const title = [
    focus.isBody ? 'Page start (body has focus)' : `${clean(focus.name) || focus.tag} — ${role}`,
    dialog === null ? null : `in the “${dialog}” popup`,
    ghost ? 'no outline' : null,
    leftover ? 'not on the loop' : null,
  ]
    .filter((part): part is string => part !== null)
    .join(', ');
  return { name, role, labelLines, meta, title, isBody: focus.isBody, ghost };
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
 * never reached in index order. Shift+Tab is the same ring backwards, so an observed Shift+Tab
 * X → Y is read as Tab Y → X: a reverse-only audit still draws and counts its stops.
 *
 * Every node after the first is reached by an observed Tab. The first node is only a Tab stop if
 * a Tab was observed arriving at it or leaving it (a self-loop counts): an autofocused control on an
 * Enter-only task is where focus started, not a stop the trace saw Tab reach, so it is drawn as a
 * leftover focus position rather than counted as "1 focus stop".
 */
export function ringOrder(trace: Trace, macro: MacroId): { node: NodeId; leftover: boolean }[] {
  const nodes = nodesOfMacro(trace, macro);
  const inRoom = new Set(nodes);
  const tabOut = new Map<NodeId, NodeId>();
  const tabbed = new Set<NodeId>();
  // Real Tab edges first, so they win the ring order over a reversed Shift+Tab edge.
  const ring = [
    ...trace.edges.filter((edge) => edge.key === 'Tab'),
    ...trace.edges.filter((edge) => edge.key === 'Shift+Tab').map((edge) => ({ from: edge.to, to: edge.from })),
  ];
  for (const edge of ring) {
    tabbed.add(edge.from);
    tabbed.add(edge.to);
    if (!inRoom.has(edge.from) || !inRoom.has(edge.to)) continue;
    if (!tabOut.has(edge.from)) tabOut.set(edge.from, edge.to);
  }

  const ordered: { node: NodeId; leftover: boolean }[] = [];
  const seen = new Set<NodeId>();
  let current = nodes.at(0);
  while (current !== undefined && !seen.has(current)) {
    seen.add(current);
    ordered.push({ node: current, leftover: !tabbed.has(current) });
    const next = tabOut.get(current);
    current = next !== undefined && !seen.has(next) ? next : undefined;
  }
  // The walk can stop early (an open Shift+Tab path leaves the seed with no outgoing edge), so a
  // node it never visited is still a stop when a Tab or Shift+Tab press was observed arriving at
  // it. Only leaving it is not enough: a skip-link target reached by Enter stays off the loop.
  const reached = new Set(
    trace.edges.filter((edge) => edge.key === 'Tab' || edge.key === 'Shift+Tab').map((edge) => edge.to),
  );
  for (const node of nodes) {
    if (!seen.has(node)) ordered.push({ node, leftover: !reached.has(node) });
  }
  return ordered;
}

/**
 * Rooms in BFS order from the start node's macro so the story reads left→right; groups the trace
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

function urlOf(trace: Trace, macro: MacroId): string {
  return trace.macros[macro]?.url ?? '';
}

/** What the task's goal asked for, in the predicate's own terms. */
function goalPhrase(trace: Trace): string {
  const goal = trace.task.goal;
  if (goal.type === 'textVisible') return `‘${clean(goal.text)}’ never appeared`;
  if (goal.type === 'urlMatches') return `no reachable page matched ‘${clean(goal.pattern)}’`;
  if (goal.type === 'focused') return `‘${clean(goal.name)}’ (${clean(goal.role)}) never held focus`;
  return 'the goal was never met';
}

export interface BlockedText {
  /** First badge line: the outcome the trace recorded. */
  label: string;
  /** Second badge line: the goal, in the predicate's own words. */
  label2: string;
  /** The recorded finding, plus any separately observed trap, for the <title>. */
  title: string;
}

/**
 * Says what the trace recorded, and nothing it did not. A blocked finding points at the start state
 * and states that no reachable focus position satisfied the goal, so the badge repeats that outcome
 * and the goal in the predicate's own words. A trap elsewhere in the trace is reported *separately*
 * — it may be unrelated to the blocked goal, and a div with a matching name does not prove the task
 * wanted an activatable control, so neither is offered as a cause.
 */
export function blockedText(trace: Trace): BlockedText {
  const finding = trace.findings.find((candidate) => candidate.kind === 'blocked');
  const explanation = finding === undefined ? null : plainExplanation(trace, finding);
  const trap = trace.findings.find((candidate) => candidate.kind === 'trap' && candidate.container !== null);
  const separately =
    trap === undefined
      ? ''
      : ` Separately, a keyboard trap was observed in the dialog “${trap.container ?? ''}”: no key leaves it.`;
  return {
    label: 'Goal not reached',
    label2: goalPhrase(trace),
    title: `${explanation ?? 'The goal was never reached.'}${separately}`,
  };
}

/** Last meaningful path segment of a recorded URL, for disambiguating two rooms with one label. */
function pathHint(url: string): string {
  const segments =
    url
      .split(/[?#]/)[0]
      ?.split('/')
      .filter((segment) => segment.length > 0) ?? [];
  return segments.at(-1) ?? '';
}

/** Group key: same URL and same open dialogs means the same room. */
function groupKey(trace: Trace, macro: MacroId): string {
  const dialogs = (trace.macros[macro]?.openDialogs ?? []).join('|');
  return `${urlOf(trace, macro)}\u0000${dialogs}`;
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

/**
 * A passage between two variants of one room. Like the inter-room connectors it travels in the gap
 * between bands rather than cutting across tiles, so the variant hand-off reads as a doorway.
 */
function intraRoomGeometry(room: Rect, fromTile: Rect, toTile: Rect): { d: string; glyphX: number; glyphY: number } {
  // Tiles leave two free channels between them: the row gap under a row, and the vertical channel
  // to the left of a tile (the room padding for the left column, the column gap otherwise).
  // Travelling those never cuts a sibling tile, which a straight run to the room gutter did.
  const rowGapY = fromTile.y + fromTile.h + TILE_GAP / 2;
  const channelX = Math.max(room.x + ROOM_PAD / 2, toTile.x - TILE_GAP / 2);
  const fromX = fromTile.x + fromTile.w / 2;
  const toY = toTile.y + toTile.h / 2;
  return {
    d: `M${fromX} ${fromTile.y + fromTile.h} V${rowGapY} H${channelX} V${toY} H${toTile.x}`,
    glyphX: (fromX + channelX) / 2,
    glyphY: rowGapY,
  };
}

function summaryOf(trace: Trace, rooms: RoomLayout[], markers: MarkerLayout[], folded: number): string {
  const tileCount = rooms.reduce((total, room) => total + room.tiles.length, 0);
  // Counted per control, from the same helper as the findings panel: one checkbox recorded in
  // two DOM states is two ghost tiles but one control, and the panel says "1 control".
  const ghostCount = invisibleFocusNodes(trace).length;
  const counts = new Map<FindingKind, number>();
  for (const marker of markers) counts.set(marker.kind, (counts.get(marker.kind) ?? 0) + marker.count);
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
  const tileWord = tileCount === 1 ? 'place the keyboard reaches' : 'places the keyboard reaches';
  const ghostNote =
    ghostCount === 0 ? '' : `, ${ghostCount} ${ghostCount === 1 ? 'control' : 'controls'} with no outline`;
  const foldedNote =
    folded === 0 ? '' : `, ${folded} more keyboard loop${folded === 1 ? '' : 's'} behind Show the whole map`;
  return `Haunted maze for “${trace.task.title}”: ${rooms.length} ${roomWord}, ${tileCount} ${tileWord}${ghostNote}${foldedNote}, ${findings}.`;
}

/** Row heights for one macro's Tab ring: a row is as tall as its tallest name needs. */
function rowHeightsForMacro(trace: Trace, macro: MacroId, dialog: string | null, cols: number): number[] {
  const heights: number[] = [];
  ringOrder(trace, macro).forEach((entry, index) => {
    const focus = trace.nodes[entry.node]?.focus;
    const lines = focus === undefined ? 1 : tileText(focus, dialog, entry.leftover).labelLines.length;
    const row = Math.floor(index / cols);
    heights[row] = Math.max(heights[row] ?? 0, tileHeightFor(lines));
  });
  return heights.length === 0 ? [TILE_H] : heights;
}

export function layoutMaze(trace: Trace, view: MazeView = 'full'): MazeLayout {
  const startNode = findStartNode(trace);
  const startMacro = startNode === null ? null : (trace.nodes[startNode]?.macro ?? null);
  const macros = orderMacros(trace, startNode);

  // Which macros the replay actually stands in: those variants must always be drawn, or the wisp
  // would have no tile to stand on.
  const visitedMacros = new Set<MacroId>();
  for (const step of trace.steps) {
    const macro = trace.nodes[step.node]?.macro;
    if (macro !== undefined) visitedMacros.add(macro);
  }
  if (startMacro !== null) visitedMacros.add(startMacro);

  // Macros a finding points at. A room is grouped by URL and dialog, so a warded dialog the replay
  // never entered is one of these: it must still draw its ring, or the room reads "0 focus stops".
  const findingMacros = new Set<MacroId>();
  for (const finding of trace.findings) {
    const primary = finding.nodes.find((node) => trace.nodes[node] !== undefined);
    const macro = primary === undefined ? undefined : trace.nodes[primary]?.macro;
    if (macro !== undefined) findingMacros.add(macro);
  }

  // Group in BFS macro order so the first macro seen fixes the room order.
  const allGroups: { key: string; macros: MacroId[] }[] = [];
  for (const macro of macros) {
    const key = groupKey(trace, macro);
    const existing = allGroups.find((group) => group.key === key);
    if (existing === undefined) allGroups.push({ key, macros: [macro] });
    else existing.macros.push(macro);
  }
  // The replay view leaves out rooms the replay never enters and no finding points at.
  const groups =
    view === 'full'
      ? allGroups
      : allGroups.filter((group) => group.macros.some((macro) => visitedMacros.has(macro) || findingMacros.has(macro)));

  const usedLabels = new Map<string, number>();
  const plans: GroupPlan[] = groups.map((group) => {
    const first = group.macros[0];
    const dialog = first === undefined ? null : dialogOf(trace, first);
    const base = dialog ?? 'Page';
    const seen = (usedLabels.get(base) ?? 0) + 1;
    usedLabels.set(base, seen);
    // Two groups can share a label (two "Page" screens). The URL's last path segment tells them
    // apart better than a bare "(2)".
    const urlHint = first === undefined ? '' : pathHint(urlOf(trace, first));
    const variants = group.macros
      .map((macro) => ({
        macro,
        visited: visitedMacros.has(macro),
        finding: findingMacros.has(macro),
        firstIndex:
          nodesOfMacro(trace, macro).at(0) === undefined
            ? Number.MAX_SAFE_INTEGER
            : focusIndex(nodesOfMacro(trace, macro)[0] ?? ''),
      }))
      .sort(
        (a, b) =>
          Number(b.visited) - Number(a.visited) ||
          Number(b.finding) - Number(a.finding) ||
          a.firstIndex - b.firstIndex ||
          a.macro.localeCompare(b.macro),
      );

    // Every variant the replay stands in is drawn — otherwise the wisp would have no tile — and so
    // is every variant a finding points at, so its marker has tiles to stand on. The full view then
    // fills the room up to the cap with the nearest other variants; the replay view stops there.
    const required = variants.filter((variant) => variant.visited || variant.finding);
    const extraVariants =
      view === 'full'
        ? variants
            .filter((variant) => !variant.visited && !variant.finding)
            .slice(0, Math.max(0, MAX_VARIANTS_PER_ROOM - required.length))
        : [];
    const drawn = [...required, ...extraVariants].map(({ macro, visited }) => ({ macro, visited }));
    const drawnMacros = new Set(drawn.map((variant) => variant.macro));
    const hidden = variants.filter((variant) => !drawnMacros.has(variant.macro));
    return {
      key: group.key,
      url: first === undefined ? '' : urlOf(trace, first),
      dialog,
      label:
        seen === 1
          ? base
          : urlHint.length > 0 && urlHint !== 'cursed-checkout'
            ? `${base} (${urlHint})`
            : `${base} (${seen})`,
      variants,
      drawn,
      hiddenVariants: hidden.length,
      hiddenNodes: sum(hidden.map((variant) => nodesOfMacro(trace, variant.macro).length)),
      trapSigil: false,
      badges: [],
      foldedSpace: view === 'full' && hidden.length > 0 ? BADGE_GAP + BADGE_H : 0,
      cols: 2,
      contentW: TILE_W,
      width: MIN_ROOM_W,
      height: 0,
    };
  });

  // Findings: one marker per (kind, room), so eight identical loop findings become one badge
  // carrying a ×8 count instead of eight stacked pills.
  const pending: {
    kind: FindingKind;
    primary: NodeId;
    planIndex: number;
    count: number;
    nodes: NodeId[][];
  }[] = [];
  for (const finding of trace.findings) {
    const primary = finding.nodes.find((node) => trace.nodes[node] !== undefined);
    if (primary === undefined) continue;
    const macro = trace.nodes[primary]?.macro;
    if (macro === undefined) continue;
    const key = groupKey(trace, macro);
    const planIndex = plans.findIndex((plan) => plan.key === key);
    if (planIndex < 0) continue;
    const existing = pending.find((entry) => entry.kind === finding.kind && entry.planIndex === planIndex);
    if (existing !== undefined) {
      existing.count += 1;
      existing.nodes.push(finding.nodes);
      continue;
    }
    pending.push({ kind: finding.kind, primary, planIndex, count: 1, nodes: [finding.nodes] });
    const plan = plans[planIndex];
    if (plan === undefined) continue;
    if (finding.kind === 'trap') plan.trapSigil = true;
    // The blocked tombstone is about the goal, not a room's ring: it gets its own slot in the grid
    // (below), so it takes no space inside the start room.
    else if (finding.kind !== 'blocked')
      plan.badges.push({ kind: finding.kind, height: badgeHeight(finding.kind), count: 1 });
  }
  for (const entry of pending) {
    const plan = plans[entry.planIndex];
    const badge = plan?.badges.find((candidate) => candidate.kind === entry.kind);
    if (badge !== undefined) badge.count = entry.count;
  }

  for (const plan of plans) {
    plan.cols = 2;
    for (const variant of plan.drawn) {
      const count = nodesOfMacro(trace, variant.macro).length;
      plan.cols = Math.max(plan.cols, count === 0 ? 1 : Math.min(count <= WRAP_AT_TWO ? 2 : MAX_ROOM_COLS, count));
    }
    plan.contentW = plan.cols * TILE_W + Math.max(0, plan.cols - 1) * TILE_GAP;
    // Rows are as tall as the tallest label in them needs, so the plan and the placement agree.
    const tilesH = sum(
      plan.drawn.flatMap((variant) => {
        const heights = rowHeightsForMacro(trace, variant.macro, plan.dialog, plan.cols);
        return [...heights, ...heights.slice(0, -1).map(() => TILE_GAP)];
      }),
    );
    // Bands are separated by a TILE_GAP when they are placed, so the planned height must include
    // those gaps or the badges eat into the last variant.
    const bandGaps = Math.max(0, plan.drawn.length - 1) * TILE_GAP;
    const variantHeader = plan.drawn.length > 1 ? VARIANT_HEADER * plan.drawn.length : 0;
    const badgeSpace = plan.badges.length === 0 ? 0 : BADGE_GAP + sum(plan.badges.map((badge) => badge.height));
    plan.width = Math.max(MIN_ROOM_W, ROOM_PAD * 2 + plan.contentW);
    plan.height =
      ROOM_PAD * 2 +
      ROOM_HEADER +
      variantHeader +
      tilesH +
      bandGaps +
      badgeSpace +
      plan.foldedSpace +
      (plan.trapSigil ? SIGIL_H : 0);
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
      macro: plan.drawn[0]?.macro ?? '',
      label: plan.label,
      dialog: plan.dialog,
      url: plan.url,
      x: colX[column] ?? MARGIN,
      y: rowY[row] ?? MARGIN,
      w: plan.width,
      h: plan.height,
      variants: [],
      tiles: [],
      kinds: [],
      hiddenVariants: plan.hiddenVariants,
      hiddenNodes: plan.hiddenNodes,
      folded: [],
      closesRing: false,
    };

    let bandTop = room.y + ROOM_PAD + ROOM_HEADER;
    plan.drawn.forEach((variant, variantIndex) => {
      const order = ringOrder(trace, variant.macro);
      const rowHeights = rowHeightsForMacro(trace, variant.macro, plan.dialog, plan.cols);
      const rowTops = rowHeights.map((_, row) =>
        rowHeights.slice(0, row).reduce((top, height) => top + height + TILE_GAP, 0),
      );
      const bandHeight =
        rowHeights.reduce((total, height) => total + height, 0) + Math.max(0, rowHeights.length - 1) * TILE_GAP;
      const variantLayout: RoomVariant = {
        macro: variant.macro,
        index: variantIndex + 1,
        tiles: [],
        // Filled in once the tiles exist, from the same count as the room header.
        label: '',
        visited: variant.visited,
        x: room.x + ROOM_PAD,
        y: bandTop + (plan.drawn.length > 1 ? VARIANT_HEADER : 0),
        w: plan.contentW,
        h: bandHeight,
      };

      order.forEach((entry, tileIndex) => {
        const focus = trace.nodes[entry.node]?.focus;
        if (focus === undefined) return;
        const text = tileText(focus, plan.dialog, entry.leftover);
        const tileColumn = tileIndex % plan.cols;
        const tileRow = Math.floor(tileIndex / plan.cols);
        const tile: TileLayout = {
          node: entry.node,
          macro: variant.macro,
          x: variantLayout.x + tileColumn * (TILE_W + TILE_GAP),
          y: variantLayout.y + (rowTops[tileRow] ?? 0),
          w: TILE_W,
          h: tileHeightFor(text.labelLines.length),
          focusIndex: focusIndex(entry.node),
          leftover: entry.leftover,
          ...text,
        };
        variantLayout.tiles.push(tile);
        room.tiles.push(tile);
        tiles.set(tile.node, tile);
      });

      variantLayout.label = `Keyboard loop ${variantIndex + 1} — ${focusStopsPhrase(countFocusStops(variantLayout.tiles).stops)}`;

      const lastNode = order.at(-1)?.node;
      const firstNode = order.at(0)?.node;
      if (
        lastNode !== undefined &&
        firstNode !== undefined &&
        trace.edges.some((edge) => edge.key === 'Tab' && edge.from === lastNode && edge.to === firstNode)
      ) {
        room.closesRing = true;
      }

      room.variants.push(variantLayout);
      bandTop = variantLayout.y + bandHeight + TILE_GAP;
    });

    const hiddenMacros = new Set(
      plans[index]?.variants
        .filter((variant) => !plan.drawn.some((drawn) => drawn.macro === variant.macro))
        .map((variant) => variant.macro) ?? [],
    );
    for (const macro of hiddenMacros) {
      for (const entry of ringOrder(trace, macro)) {
        const focus = trace.nodes[entry.node]?.focus;
        if (focus === undefined) continue;
        room.folded.push({ node: entry.node, title: tileText(focus, plan.dialog, entry.leftover).title });
      }
    }

    rooms.push(room);
  });

  for (const entry of pending) {
    const room = rooms[entry.planIndex];
    if (room !== undefined && !room.kinds.includes(entry.kind)) room.kinds.push(entry.kind);
  }

  // The "Goal unreachable" tombstone stands under the grid column that ends highest, beside the
  // rooms rather than at the foot of a tall start room. In the Cursed Checkout map that puts it
  // under the dialog, level with the start room's tiles, so it is on screen with the wisp (G-74).
  const columnBottom = colX.map((_, column) =>
    largest(
      plans
        .map((plan, index) => ({ plan, index }))
        .filter(({ index }) => index % gridCols === column)
        .map(({ plan, index }) => (rowY[Math.floor(index / gridCols)] ?? MARGIN) + plan.height),
    ),
  );
  const goalColumn = columnBottom.reduce(
    (best, bottom, column) => (bottom < (columnBottom[best] ?? Number.POSITIVE_INFINITY) ? column : best),
    0,
  );
  const goalSlot = {
    x: colX[goalColumn] ?? MARGIN,
    // Half a room gap: it belongs to the map, not to the room above it, and every unit counts for
    // keeping it above the fold of a 720 px window.
    y: (columnBottom[goalColumn] ?? 0) + ROOM_GAP / 2,
    w: colWidths[goalColumn] ?? MIN_ROOM_W,
  };
  const hasBlocked = pending.some((entry) => entry.kind === 'blocked');

  const markers: MarkerLayout[] = [];
  const markerPrimary: NodeId[] = [];
  const slotUsed = new Map<MacroId, number>();
  for (const entry of pending) {
    const room = rooms[entry.planIndex];
    const plan = plans[entry.planIndex];
    if (room === undefined || plan === undefined) continue;
    const macro = trace.nodes[entry.primary]?.macro ?? null;
    const base: MarkerLayout = {
      x: room.x + ROOM_PAD,
      y: room.y,
      w: room.w - ROOM_PAD * 2,
      h: badgeHeight(entry.kind),
      kind: entry.kind,
      room: room.macro,
      variant: macro,
      count: entry.count,
      label: entry.count > 1 ? `${FINDING_LABEL[entry.kind]} ×${entry.count}` : FINDING_LABEL[entry.kind],
      title: FINDING_TITLE[entry.kind](room.label, room.dialog, entry.count),
    };
    const second = FINDING_LABEL_2[entry.kind];
    if (second !== undefined) base.label2 = second;

    if (entry.kind === 'blocked') {
      const text = blockedText(trace);
      base.label = entry.count > 1 ? `${text.label} ×${entry.count}` : text.label;
      base.label2 = text.label2;
      base.title = text.title;
    }

    if (entry.kind === 'intentional-loop') {
      // Neutral on purpose: a key with a single edge out of the ring can still fail to recover
      // focus, so the badge names no key and no exit count. The finding's own explanation and the
      // trace list carry the classifier's reasoning.
      const badge = FINDING_LABEL['intentional-loop'];
      base.label = entry.count > 1 ? `${badge} ×${entry.count}` : badge;
      base.title = FINDING_TITLE['intentional-loop'](room.label, room.dialog, entry.count);
    }

    if (entry.kind === 'trap') {
      const badgeStack = sum(plan.badges.map((badge) => badge.height));
      const bandTop = room.y + room.h - ROOM_PAD - badgeStack - plan.foldedSpace - SIGIL_H;
      base.y = bandTop;
      base.h = SIGIL_H;
      base.rune = { cx: room.x + room.w / 2, cy: bandTop + 44, r: 33 };
      markers.push(base);
      markerPrimary.push(entry.primary);
      continue;
    }

    if (entry.kind === 'blocked') {
      base.x = goalSlot.x;
      base.y = goalSlot.y;
      base.w = goalSlot.w;
    } else {
      const slot = slotUsed.get(room.macro) ?? 0;
      slotUsed.set(room.macro, slot + 1);
      const stackHeight = sum(plan.badges.map((badge) => badge.height));
      const offset = sum(plan.badges.slice(0, slot).map((badge) => badge.height));
      base.y = room.y + room.h - ROOM_PAD - plan.foldedSpace - stackHeight + offset;
    }
    if (entry.kind === 'blocked') base.stone = { x: base.x + 11, y: base.y + 8, w: 70, h: 60 };
    markers.push(base);
    markerPrimary.push(entry.primary);
  }

  // Extras that need the tiles: fog, warded circle + Esc door, lanterns + exit door.
  markers.forEach((marker, index) => {
    const room = rooms.find((candidate) => candidate.macro === marker.room);
    const primary = markerPrimary[index];
    if (room === undefined || primary === undefined) return;
    const primaryTile = tiles.get(primary);
    const variant = room.variants.find((candidate) => candidate.macro === marker.variant) ?? room.variants[0];

    if (marker.kind === 'intentional-loop' && variant !== undefined && variant.tiles.length > 0) {
      const left = Math.min(...variant.tiles.map((tile) => tile.x)) - 10;
      const top = Math.min(...variant.tiles.map((tile) => tile.y)) - 10;
      const right = Math.max(...variant.tiles.map((tile) => tile.x + tile.w)) + 10;
      const bottom = Math.max(...variant.tiles.map((tile) => tile.y + tile.h)) + 10;
      marker.ellipse = {
        cx: (left + right) / 2,
        cy: (top + bottom) / 2,
        rx: (right - left) / 2,
        ry: (bottom - top) / 2,
      };
      const firstTile = variant.tiles[0];
      if (firstTile !== undefined) {
        marker.exitDoor = {
          x: firstTile.x + firstTile.w - 14,
          y: firstTile.y + firstTile.h / 2 - 15,
          w: 34,
          h: 30,
          // Neutral: the door says "exit" rather than naming a key the badge cannot vouch for.
          label: 'exit',
        };
      }
    }

    if (marker.kind === 'focus-lost' && primaryTile !== undefined) {
      marker.fog = {
        cx: primaryTile.x + primaryTile.w / 2,
        cy: primaryTile.y + primaryTile.h / 2,
        rx: primaryTile.w / 2 + 6,
        ry: primaryTile.h / 2 + 6,
      };
    }

    if (marker.kind === 'completed' && primaryTile !== undefined) {
      const doorX = primaryTile.x + primaryTile.w - 20;
      marker.door = { x: doorX, y: primaryTile.y + 16, w: 18, h: 30 };
      const goalIndex = trace.steps.findIndex((step) => step.node === primary);
      const limit = goalIndex < 0 ? trace.steps.length : goalIndex + 1;
      marker.lanterns = trace.steps
        .slice(0, limit)
        .map((step) => tiles.get(step.node))
        .filter((tile): tile is TileLayout => tile !== undefined)
        .map((tile) => ({ x: tile.x + tile.w - 26, y: tile.y + 2 }));
    }
  });

  // Cross-room edges: Enter/Space/Escape that change room. Same-room Tab results are the corridor.
  const roomOfMacro = new Map<MacroId, RoomLayout>();
  for (const room of rooms) {
    for (const variant of room.variants) roomOfMacro.set(variant.macro, room);
  }
  const connectors: ConnectorLayout[] = [];
  const grouped = new Map<string, { from: NodeId; to: NodeId; keys: Key[] }>();
  for (const edge of trace.edges) {
    const fromTile = tiles.get(edge.from);
    const toTile = tiles.get(edge.to);
    if (fromTile === undefined || toTile === undefined) continue;
    const fromRoom = roomOfMacro.get(fromTile.macro);
    const toRoom = roomOfMacro.get(toTile.macro);
    if (fromRoom === undefined || toRoom === undefined) continue;
    // A macro change that stays in the same room is a variant hand-off (a control appeared or a
    // dialog opened); it still needs a connector or the two rings read as disconnected.
    if (fromRoom === toRoom && fromTile.macro === toTile.macro) continue;
    const key = `${edge.from}->${edge.to}`;
    const existing = grouped.get(key);
    if (existing === undefined) grouped.set(key, { from: edge.from, to: edge.to, keys: [edge.key] });
    else if (!existing.keys.includes(edge.key)) existing.keys.push(edge.key);
  }

  for (const group of grouped.values()) {
    const fromTile = tiles.get(group.from);
    const toTile = tiles.get(group.to);
    const fromRoom = fromTile === undefined ? undefined : roomOfMacro.get(fromTile.macro);
    const toRoom = toTile === undefined ? undefined : roomOfMacro.get(toTile.macro);
    if (fromTile === undefined || toTile === undefined || fromRoom === undefined || toRoom === undefined) continue;
    const geometry =
      fromRoom === toRoom
        ? intraRoomGeometry(fromRoom, fromTile, toTile)
        : connectorGeometry(fromRoom, fromTile, toRoom, toTile);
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
  const gridHeight = plans.length === 0 ? MARGIN * 2 : sum(rowHeights) + (gridRows - 1) * ROOM_GAP + MARGIN * 2;
  const height = hasBlocked ? Math.max(gridHeight, goalSlot.y + badgeHeight('blocked') + MARGIN) : gridHeight;

  const replayNodes: NodeId[] = [];
  for (const step of trace.steps) {
    if (!replayNodes.includes(step.node)) replayNodes.push(step.node);
  }

  // Everything the map leaves out: folded variants of drawn rooms, plus, in the replay view, every
  // variant of a room it left out altogether.
  const leftOut = allGroups
    .filter((group) => !groups.includes(group))
    .reduce((total, group) => total + group.macros.length, 0);
  const foldedVariants = rooms.reduce((total, room) => total + room.hiddenVariants, 0) + leftOut;

  return {
    width,
    height,
    startNode,
    rooms,
    connectors,
    markers,
    tiles,
    replayNodes,
    foldedVariants,
    totalRooms: allGroups.length,
    summary: summaryOf(trace, rooms, markers, foldedVariants),
  };
}

function badgeHeight(kind: FindingKind): number {
  return kind === 'blocked' ? 78 : BADGE_H;
}
