import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import type { FindingKind, MacroId, NodeId, Trace } from '@tabquest/core';
import {
  layoutMaze,
  nodeAtStep,
  trailNodes,
  BADGE_H,
  ROOM_HEADER,
  ROOM_PAD,
  TILE_FIRST_LINE,
  TILE_GAP,
  TILE_LINE_H,
  type ConnectorLayout,
  type MarkerLayout,
  type RoomLayout,
  type RoomVariant,
  type TileLayout,
} from './layout';
import { backwardsFocusSteps, type BackwardsStep } from '../trace/backwardsFocus';
import { revealWithin } from './reveal';
import styles from './Maze.module.css';

export interface MazeProps {
  trace: Trace;
  /** 1-based step currently shown; 0 means before the first press (wisp on the start node). */
  step: number;
  reducedMotion: boolean;
}

/** How far the fog strips reach into the viewport; keep in step with `.fogTop` etc. in the CSS. */
const FOG_X = 28;
/** Radius, in plan units, of the pool the lamp keeps fully lit around the wisp. */
const LAMP_LIT = 240;
const FOG_Y = 36;

const BADGE_ICON_X = 14;
const BADGE_TEXT_X = 32;

const BADGE_CLASS: Record<FindingKind, string | undefined> = {
  trap: styles.badgeTrap,
  'intentional-loop': styles.badgeLoop,
  blocked: styles.badgeBlocked,
  completed: styles.badgeCompleted,
  'focus-lost': styles.badgeFog,
};

function cx(...values: (string | false | null | undefined)[]): string {
  return values.filter((value): value is string => typeof value === 'string' && value.length > 0).join(' ');
}

function roomTint(room: RoomLayout): string {
  if (room.kinds.includes('trap')) return styles.roomTrap ?? '';
  if (room.kinds.includes('blocked')) return styles.roomBlocked ?? '';
  if (room.kinds.includes('completed')) return styles.roomCompleted ?? '';
  if (room.kinds.includes('intentional-loop')) return styles.roomLoop ?? '';
  if (room.kinds.includes('focus-lost')) return styles.roomFog ?? '';
  return '';
}

function roomTitle(room: RoomLayout): string {
  const stops = room.tiles.length === 1 ? 'focus stop' : 'focus stops';
  const kind = room.dialog === null ? 'page' : `dialog "${room.dialog}"`;
  const ghosts = room.tiles.filter((tile) => tile.ghost).length;
  const ghostNote = ghosts === 0 ? '' : `, ${ghosts} with no visible focus indicator`;
  const variants = room.variants.length <= 1 ? '' : `, ${room.variants.length} Tab loops`;
  const folded =
    room.hiddenVariants === 0
      ? ''
      : `, ${room.hiddenVariants} more Tab loop${room.hiddenVariants === 1 ? '' : 's'} not drawn`;
  return `Room "${room.label}" (${kind}${variants}): ${room.tiles.length} ${stops}${ghostNote}${folded}.`;
}

/** The Tab ring reads as a corridor: consecutive tiles are joined in the gap between rows. */
function corridorPath(tiles: TileLayout[]): string {
  const segments: string[] = [];
  for (let index = 0; index < tiles.length - 1; index += 1) {
    const from = tiles[index];
    const to = tiles[index + 1];
    if (from === undefined || to === undefined) continue;
    const fromY = from.y + from.h / 2;
    const toY = to.y + to.h / 2;
    if (Math.abs(from.y - to.y) < 1) segments.push(`M${from.x + from.w} ${fromY} H${to.x}`);
    else
      segments.push(
        `M${from.x + from.w} ${fromY} h10 V${from.y + from.h + TILE_GAP / 2} H${to.x - 10} V${toY} H${to.x}`,
      );
  }
  return segments.join(' ');
}

function MarkerIcon({ kind }: { kind: FindingKind }) {
  switch (kind) {
    case 'trap':
      return (
        <>
          <circle r={7} className={styles.iconStroke} />
          <line x1={-5} y1={5} x2={5} y2={-5} className={styles.iconStroke} />
        </>
      );
    case 'intentional-loop':
      return (
        <>
          <circle r={7} className={styles.iconLoop} />
          <path d="M3 -4 l4 4 -4 4" className={styles.iconLoop} />
        </>
      );
    case 'blocked':
      return (
        <>
          <path d="M-6 7 V0 a6 6 0 0 1 12 0 V7 Z" className={styles.iconStroke} />
          <line x1={0} y1={-3} x2={0} y2={3} className={styles.iconStroke} />
        </>
      );
    case 'completed':
      return (
        <>
          <rect x={-6} y={-7} width={12} height={14} rx={1} className={styles.iconDoor} />
          <circle cx={3} cy={0} r={1.5} className={styles.iconDoor} />
        </>
      );
    case 'focus-lost':
      return (
        <>
          <ellipse cx={-3} cy={-1} rx={6} ry={4} className={styles.iconFog} />
          <ellipse cx={4} cy={2} rx={5} ry={3} className={styles.iconFog} />
        </>
      );
  }
}

/** Shared halves for the badges and for the carved trap sigil. */
function MarkerFrame({ marker, children }: { marker: MarkerLayout; children: ReactNode }) {
  return (
    <g
      data-testid="finding-marker"
      data-kind={marker.kind}
      data-room={marker.room}
      data-label={marker.label}
      data-count={marker.count}
    >
      <title>{marker.title}</title>
      {children}
    </g>
  );
}

/** The trap is marked in the room: a large circle-slash sigil over the red hatching. */
function TrapSigil({ marker }: { marker: MarkerLayout }) {
  const rune = marker.rune;
  if (rune === undefined) return null;
  const { cx: x, cy: y, r } = rune;
  return (
    <MarkerFrame marker={marker}>
      <circle cx={x} cy={y} r={r} className={styles.trapRune} />
      <circle cx={x} cy={y} r={r - 7} className={styles.trapRuneInner} aria-hidden="true" />
      <line x1={x - r * 0.62} y1={y + r * 0.62} x2={x + r * 0.62} y2={y - r * 0.62} className={styles.trapSlash} />
      {[0, 90, 180, 270].map((angle) => {
        const radians = (angle * Math.PI) / 180;
        const inner = r + 6;
        const outer = r + 13;
        return (
          <line
            key={angle}
            x1={x + Math.cos(radians) * inner}
            y1={y + Math.sin(radians) * inner}
            x2={x + Math.cos(radians) * outer}
            y2={y + Math.sin(radians) * outer}
            className={styles.trapTick}
            aria-hidden="true"
          />
        );
      })}
      <text x={x} y={y + r + 36} textAnchor="middle" className={styles.trapLabel}>
        {marker.label}
      </text>
    </MarkerFrame>
  );
}

/**
 * The purple counterpart of the trap's carved rune. A loop room the replay never entered has no
 * tiles, so without this its panel is an empty box and the red-vs-purple contrast — the point of
 * the classifier — has nothing to look at. Decorative: the badge and the findings carry the text.
 */
function WardSigil({ room, markers }: { room: RoomLayout; markers: MarkerLayout[] }) {
  const top = room.y + ROOM_PAD + ROOM_HEADER;
  // Sit above the whole finding stack (badges, a trap band, the fold row), not just one badge.
  const stackTop =
    markers.length === 0 ? room.y + room.h - ROOM_PAD : Math.min(...markers.map((markerLayout) => markerLayout.y));
  const bottom = Math.max(top + 40, stackTop - 8);
  const cx = room.x + room.w / 2;
  const available = Math.max(80, bottom - top);
  const r = Math.max(18, Math.min(44, (available - 74) / 2));
  const cy = top + available / 2;
  // A 28-degree gap at the bottom is the door; the arc is dashed like the ring ward.
  const gap = (14 * Math.PI) / 180;
  const start = Math.PI / 2 + gap;
  const end = Math.PI / 2 - gap;
  // The ward never names a key. A dialog name or a single edge out of the ring can make any parse
  // read "ESC LEAVES" on a loop that only recovers by another key, so the symbol stays neutral and
  // the badge beside it keeps the graph's exit list.
  const label = 'WARDED · KEYBOARD EXIT';

  return (
    <g data-testid="ward-sigil" aria-hidden="true">
      <path
        d={`M${cx + r * Math.cos(start)} ${cy + r * Math.sin(start)} A${r} ${r} 0 1 1 ${cx + r * Math.cos(end)} ${cy + r * Math.sin(end)}`}
        className={styles.wardCircle}
      />
      <g transform={`translate(${cx} ${cy + r})`}>
        <rect x={-7} y={-3} width={14} height={16} rx={2} className={styles.wardDoor} />
        <circle cx={3} cy={5} r={1.6} className={styles.wardDoorKnob} />
      </g>
      <text x={cx} y={cy + r + 34} textAnchor="middle" className={styles.wardLabel}>
        {label}
      </text>
    </g>
  );
}

/** Blocked: a tombstone slab engraved with the reason, beside the text label. */
function TombstoneBadge({ marker }: { marker: MarkerLayout }) {
  const stone = marker.stone;
  return (
    <MarkerFrame marker={marker}>
      <rect
        x={marker.x}
        y={marker.y}
        width={marker.w}
        height={marker.h}
        rx={8}
        className={cx(styles.badge, BADGE_CLASS[marker.kind])}
      />
      {stone === undefined ? null : (
        <g className={styles.tombstone} aria-hidden="true">
          <path
            d={`M${stone.x} ${stone.y + stone.h} V${stone.y + stone.h / 2} a${stone.w / 2} ${stone.h / 2.4} 0 0 1 ${stone.w} 0 V${stone.y + stone.h} Z`}
            className={styles.tombstoneStone}
          />
          <line
            x1={stone.x + stone.w / 2}
            y1={stone.y + 12}
            x2={stone.x + stone.w / 2}
            y2={stone.y + 28}
            className={styles.tombstoneCross}
          />
          <line
            x1={stone.x + stone.w / 2 - 8}
            y1={stone.y + 19}
            x2={stone.x + stone.w / 2 + 8}
            y2={stone.y + 19}
            className={styles.tombstoneCross}
          />
          <text x={stone.x + stone.w / 2} y={stone.y + 42} textAnchor="middle" className={styles.tombstoneText}>
            GOAL
          </text>
          <text x={stone.x + stone.w / 2} y={stone.y + 53} textAnchor="middle" className={styles.tombstoneText}>
            UNREACHED
          </text>
        </g>
      )}
      <g transform={`translate(${marker.x + marker.w - 22} ${marker.y + 18})`}>
        <g transform="scale(0.8)">
          <MarkerIcon kind="blocked" />
        </g>
      </g>
      <text
        x={marker.x + (stone === undefined ? BADGE_TEXT_X : stone.w + 22)}
        y={marker.y + 24}
        className={styles.badgeText}
      >
        {marker.label}
      </text>
      {marker.label2 === undefined ? null : (
        <text
          x={marker.x + (stone === undefined ? BADGE_TEXT_X : stone.w + 22)}
          y={marker.y + 43}
          className={styles.badgeTextSmall}
        >
          {marker.label2}
        </text>
      )}
    </MarkerFrame>
  );
}

function MarkerBadge({ marker }: { marker: MarkerLayout }) {
  if (marker.kind === 'trap') return <TrapSigil marker={marker} />;
  if (marker.kind === 'blocked') return <TombstoneBadge marker={marker} />;
  return (
    <MarkerFrame marker={marker}>
      <rect
        x={marker.x}
        y={marker.y}
        width={marker.w}
        height={marker.h}
        rx={marker.h / 2}
        className={cx(styles.badge, BADGE_CLASS[marker.kind])}
      />
      <g transform={`translate(${marker.x + BADGE_ICON_X} ${marker.y + marker.h / 2})`}>
        <MarkerIcon kind={marker.kind} />
      </g>
      <text x={marker.x + BADGE_TEXT_X} y={marker.y + marker.h / 2 + 4} className={styles.badgeText}>
        {marker.label}
      </text>
    </MarkerFrame>
  );
}

/** Decorations that belong behind the tiles of one variant: the ward and the fog patch. */
function MarkerDecorUnder({ marker }: { marker: MarkerLayout }) {
  return (
    <g aria-hidden="true" data-testid="finding-decor" data-kind={marker.kind}>
      {marker.ellipse === undefined ? null : (
        <>
          <ellipse
            cx={marker.ellipse.cx}
            cy={marker.ellipse.cy}
            rx={marker.ellipse.rx}
            ry={marker.ellipse.ry}
            className={styles.loopWard}
          />
          {Array.from({ length: 10 }, (_, index) => {
            const angle = (index / 10) * Math.PI * 2;
            const inner = 0.98;
            const outer = 1.05;
            return (
              <line
                key={index}
                x1={marker.ellipse!.cx + Math.cos(angle) * marker.ellipse!.rx * inner}
                y1={marker.ellipse!.cy + Math.sin(angle) * marker.ellipse!.ry * inner}
                x2={marker.ellipse!.cx + Math.cos(angle) * marker.ellipse!.rx * outer}
                y2={marker.ellipse!.cy + Math.sin(angle) * marker.ellipse!.ry * outer}
                className={styles.loopRune}
              />
            );
          })}
        </>
      )}
      {marker.fog === undefined ? null : (
        <g className={styles.fogGroup}>
          <ellipse
            cx={marker.fog.cx}
            cy={marker.fog.cy}
            rx={marker.fog.rx}
            ry={marker.fog.ry}
            className={styles.fogPatch}
          />
          <ellipse
            cx={marker.fog.cx + marker.fog.rx * 0.45}
            cy={marker.fog.cy + marker.fog.ry * 0.3}
            rx={marker.fog.rx * 0.7}
            ry={marker.fog.ry * 0.55}
            className={styles.fogPatchSoft}
          />
        </g>
      )}
    </g>
  );
}

/** Decorations that belong on top of the tiles: the "Esc" door and the lantern path. */
function MarkerDecorOver({ marker }: { marker: MarkerLayout }) {
  return (
    <g aria-hidden="true" data-testid="finding-decor" data-kind={marker.kind}>
      {marker.exitDoor === undefined ? null : (
        <g className={styles.exitDoorGlyph}>
          <rect
            x={marker.exitDoor.x}
            y={marker.exitDoor.y}
            width={marker.exitDoor.w}
            height={marker.exitDoor.h}
            rx={4}
          />
          <text
            x={marker.exitDoor.x + marker.exitDoor.w / 2}
            y={marker.exitDoor.y + 19}
            textAnchor="middle"
            className={styles.exitDoorKey}
          >
            {marker.exitDoor.label}
          </text>
        </g>
      )}
      {marker.lanterns === undefined ? null : (
        <g className={styles.lanterns}>
          {marker.lanterns.map((lantern, index) => (
            <g key={`${lantern.x}-${lantern.y}-${index}`} transform={`translate(${lantern.x} ${lantern.y})`}>
              <rect x={-5} y={-8} width={10} height={16} rx={3} className={styles.lanternBody} />
              <circle r={2.4} className={styles.lanternFlame} />
            </g>
          ))}
        </g>
      )}
      {marker.door === undefined ? null : (
        <g className={styles.exitDoorGroup}>
          <rect
            x={marker.door.x}
            y={marker.door.y}
            width={marker.door.w}
            height={marker.door.h}
            rx={3}
            className={styles.exitDoor}
          />
          <circle
            cx={marker.door.x + marker.door.w - 5}
            cy={marker.door.y + marker.door.h / 2}
            r={1.8}
            className={styles.exitDoorKnob}
          />
        </g>
      )}
    </g>
  );
}

/**
 * Marks a focus position that was the source or destination of a backwards focus jump. Decorative
 * for assistive tech (aria-hidden): the step list carries the same fact as text. The arrow shape
 * and its colour are two signals, and the base class has no motion.
 */
function BackwardsArrow() {
  return (
    <g className={styles.backwardsArrow} aria-hidden="true">
      <title>Focus jumped backwards</title>
      <path d="M10 2 L2 10 L10 18 M2 10 H20" />
    </g>
  );
}

function Tile({ tile, current, backwards }: { tile: TileLayout; current: boolean; backwards: BackwardsStep[] }) {
  // Geometry comes from layout.ts so a tile's drawn lines and its height cannot drift apart.
  const firstLineY = tile.y + TILE_FIRST_LINE;
  return (
    <g
      data-testid="maze-tile"
      data-node={tile.node}
      data-macro={tile.macro}
      data-x={tile.x}
      data-y={tile.y}
      data-ghost={tile.ghost ? 'true' : 'false'}
    >
      <title>{tile.title}</title>
      <rect
        x={tile.x}
        y={tile.y}
        width={tile.w}
        height={tile.h}
        rx={7}
        className={cx(
          styles.tile,
          tile.leftover && styles.tileLeftover,
          tile.ghost && styles.tileGhost,
          current && styles.tileCurrent,
        )}
      />
      {tile.ghost ? (
        <g
          className={styles.ghostMark}
          transform={`translate(${tile.x + tile.w - 20} ${tile.y + 18})`}
          aria-hidden="true"
        >
          <path d="M0 -8 a7 7 0 0 1 7 7 v10 l-3.5 -3 -3.5 3 -3.5 -3 -3.5 3 v-10 a7 7 0 0 1 7 -7z" />
          <circle cx={-2.4} cy={-1} r={1.2} />
          <circle cx={2.4} cy={-1} r={1.2} />
        </g>
      ) : null}
      {backwards.some((entry) => entry.fromNode === tile.node || entry.toNode === tile.node) ? (
        <g transform={`translate(${tile.x + tile.w - 34} ${tile.y + 54})`}>
          <BackwardsArrow />
        </g>
      ) : null}
      {tile.labelLines.map((line, index) => (
        <text key={line + index} x={tile.x + 12} y={firstLineY + index * TILE_LINE_H} className={styles.tileName}>
          {line}
        </text>
      ))}
      <text x={tile.x + 12} y={tile.y + tile.h - 12} className={styles.tileMeta}>
        {tile.meta}
      </text>
    </g>
  );
}

function Variant({
  variant,
  showLabel,
  markers,
  current,
  backwards,
}: {
  variant: RoomVariant;
  showLabel: boolean;
  markers: MarkerLayout[];
  current: TileLayout | undefined;
  backwards: BackwardsStep[];
}) {
  return (
    <g data-testid="maze-variant" data-macro={variant.macro} data-visited={variant.visited ? 'true' : 'false'}>
      <title>{`${variant.label}${variant.visited ? '' : ', not visited by this replay'}`}</title>
      {showLabel ? (
        <text x={variant.x} y={variant.y - 7} className={styles.variantLabel}>
          {variant.label}
          {variant.visited ? '' : ' · not visited'}
        </text>
      ) : null}
      {markers
        .filter(
          (marker) => marker.variant === variant.macro && (marker.ellipse !== undefined || marker.fog !== undefined),
        )
        .map((marker, index) => (
          <MarkerDecorUnder key={`under-${marker.kind}-${index}`} marker={marker} />
        ))}
      <path d={corridorPath(variant.tiles)} className={styles.corridor} aria-hidden="true" />
      {variant.tiles.map((tile) => (
        <Tile key={tile.node} tile={tile} current={tile.node === current?.node} backwards={backwards} />
      ))}
    </g>
  );
}

function Room({
  room,
  variants,
  markers,
  current,
  backwards,
  fullGraph,
}: {
  room: RoomLayout;
  /** The variants to draw: all of them when the full graph is shown, else only replayed ones. */
  variants: RoomVariant[];
  markers: MarkerLayout[];
  current: TileLayout | undefined;
  backwards: BackwardsStep[];
  fullGraph: boolean;
}) {
  const drawnTiles = variants.flatMap((variant) => variant.tiles);
  const foldedTop = room.y + room.h - ROOM_PAD - BADGE_H + 2;
  return (
    <g
      data-testid="maze-room"
      data-room={room.macro}
      data-label={room.label}
      data-variants={room.variants.length}
      data-folded={room.hiddenVariants}
    >
      <title>{roomTitle(room)}</title>
      <rect x={room.x} y={room.y} width={room.w} height={room.h} rx={14} className={cx(styles.room, roomTint(room))} />
      {/* The room's title strip: paper under its name, so the label reads at full contrast however
          deep the lamp's night falls on the floor around it. */}
      <rect
        x={room.x + 1.5}
        y={room.y + 1.5}
        width={room.w - 3}
        height={ROOM_PAD + 44}
        className={styles.roomHead}
        aria-hidden="true"
      />
      <text x={room.x + ROOM_PAD} y={room.y + ROOM_PAD + 16} className={styles.roomLabel}>
        {room.label}
      </text>
      <text x={room.x + ROOM_PAD} y={room.y + ROOM_PAD + 33} className={styles.roomMeta}>
        {room.dialog === null ? 'Page' : 'Dialog'} · {drawnTiles.length}{' '}
        {drawnTiles.length === 1 ? 'focus stop' : 'focus stops'}
        {variants.length > 1 ? ` · ${variants.length} Tab loops` : ''}
      </text>
      {drawnTiles.length === 0
        ? markers
            .filter((marker) => marker.kind === 'intentional-loop')
            .map((_marker, index) => <WardSigil key={`ward-${index}`} room={room} markers={markers} />)
        : null}
      {variants.map((variant) => (
        <Variant
          key={variant.macro}
          variant={variant}
          showLabel={variants.length > 1}
          markers={markers}
          current={current}
          backwards={backwards}
        />
      ))}
      {room.closesRing ? (
        <g>
          <title>Tab from the last focus stop returns to the first: the loop closes.</title>
          <text x={room.x + room.w - ROOM_PAD} y={room.y + ROOM_PAD + 33} textAnchor="end" className={styles.ringEnd}>
            Tab ↺
          </text>
        </g>
      ) : null}
      {markers
        .filter((marker) => marker.lanterns !== undefined || marker.exitDoor !== undefined || marker.door !== undefined)
        .map((marker, index) => (
          <MarkerDecorOver key={`over-${marker.kind}-${index}`} marker={marker} />
        ))}
      {fullGraph && room.hiddenVariants > 0 ? (
        <g data-testid="maze-folded" data-room={room.macro} data-count={room.hiddenVariants}>
          <title>
            {`${room.hiddenVariants} more Tab loop${room.hiddenVariants === 1 ? '' : 's'} of "${room.label}" not drawn: ${room.hiddenNodes} focus stop${room.hiddenNodes === 1 ? '' : 's'} with no replay step. The trace list still has every step.`}
          </title>
          <rect
            x={room.x + ROOM_PAD}
            y={foldedTop}
            width={room.w - ROOM_PAD * 2}
            height={BADGE_H - 4}
            rx={(BADGE_H - 4) / 2}
            className={styles.foldedBadge}
          />
          <text x={room.x + ROOM_PAD + 16} y={foldedTop + 18} className={styles.foldedText}>
            {room.hiddenVariants} more Tab loop{room.hiddenVariants === 1 ? '' : 's'} · {room.hiddenNodes} focus stop
            {room.hiddenNodes === 1 ? '' : 's'} not shown
          </text>
          {/* Folded nodes still get a title, so every recorded focus position keeps its text
              identity even when its tile is not drawn. */}
          <desc>
            {room.folded.length === 0
              ? ''
              : `Folded focus positions: ${room.folded.map((entry) => entry.title).join('; ')}.`}
          </desc>
          {room.folded.map((entry) => (
            <g key={entry.node} data-testid="maze-folded-node" data-node={entry.node}>
              <title>{entry.title}</title>
            </g>
          ))}
        </g>
      ) : null}
      {markers.map((marker, index) => (
        <MarkerBadge key={`${marker.kind}-${index}`} marker={marker} />
      ))}
    </g>
  );
}

function Connector({ connector }: { connector: ConnectorLayout }) {
  return (
    <g data-testid="maze-connector" data-from={connector.from} data-to={connector.to}>
      <title>{connector.title}</title>
      <path d={connector.d} className={styles.connector} />
      <g transform={`translate(${connector.glyphX} ${connector.glyphY})`}>
        <rect
          x={-connector.glyphW / 2}
          y={-11}
          width={connector.glyphW}
          height={22}
          rx={11}
          className={styles.keyGlyph}
        />
        <text y={4} textAnchor="middle" className={styles.keyText}>
          {connector.label}
        </text>
      </g>
    </g>
  );
}

/**
 * The red string pinned from tile to tile in visit order. Each run leaves the tile from the edge
 * that faces the next one, so the string mostly crosses the gaps between tiles rather than their
 * names, and bows slightly like a real thread under its own weight. Decoration only: the trace list
 * says the same thing in words.
 */
function stringGeometry(tiles: TileLayout[]): { d: string; pins: { x: number; y: number }[] } {
  const parts: string[] = [];
  const pins: { x: number; y: number }[] = [];
  for (let index = 1; index < tiles.length; index += 1) {
    const a = tiles[index - 1]!;
    const b = tiles[index]!;
    const ax = a.x + a.w / 2;
    const ay = a.y + a.h / 2;
    const bx = b.x + b.w / 2;
    const by = b.y + b.h / 2;
    const vertical = Math.abs(by - ay) >= Math.abs(bx - ax);
    const from = vertical ? { x: ax, y: by > ay ? a.y + a.h : a.y } : { x: bx > ax ? a.x + a.w : a.x, y: ay };
    const to = vertical ? { x: bx, y: by > ay ? b.y : b.y + b.h } : { x: bx > ax ? b.x : b.x + b.w, y: by };
    const sag = Math.min(26, Math.hypot(to.x - from.x, to.y - from.y) / 6);
    const cx = (from.x + to.x) / 2 + (vertical ? sag : 0);
    const cy = (from.y + to.y) / 2 + (vertical ? 0 : sag);
    parts.push(`M${from.x} ${from.y} Q${cx} ${cy} ${to.x} ${to.y}`);
    // A tile is pinned where the string first touches it: its departure for the first tile, its
    // arrival for every later one.
    if (index === 1) pins.push(from);
    pins.push(to);
  }
  return { d: parts.join(' '), pins };
}

/**
 * The haunted maze: one panelled room per macro state, one tile per focusable node, a will-o'-wisp
 * on the node focus stands on at `step`, and a tail for the last three presses. Macros that share a
 * dialog and URL are one room with variant rings, so a real 87-node trace stays readable; the viewport
 * scrolls (and is focusable) rather than shrinking the type. Every group carries a `<title>`; the
 * trace list next to it is the full text equivalent.
 */
export function Maze({ trace, step, reducedMotion }: MazeProps) {
  const layout = useMemo(() => layoutMaze(trace), [trace]);
  const backwards = useMemo(() => backwardsFocusSteps(trace), [trace]);
  const [fullGraph, setFullGraph] = useState(false);
  // Which sides of the scroll window still have content beyond the edge. The fog strips are
  // siblings of the viewport, so the viewport's own focus ring is never clipped by a mask.
  const [fog, setFog] = useState({ top: false, bottom: false, left: false, right: false });
  // A strip suppressed because the focused tile is under it must vanish instantly; fading it out
  // would still paint over the tile's outline for the length of the transition.
  const [fogInstant, setFogInstant] = useState({ top: false, bottom: false, left: false, right: false });
  const viewportRef = useRef<HTMLDivElement>(null);
  const graphId = useId();

  const currentNode = nodeAtStep(trace, step);
  const current = currentNode === null ? undefined : layout.tiles.get(currentNode);

  // Which macros have a finding: a room that holds one stays visible even when the replay never
  // stood in it, because hiding the trap behind a toggle would hide the point of the map.
  const findingRooms = useMemo(() => new Set(layout.markers.map((marker) => marker.room)), [layout]);

  // Room each macro belongs to, so the wisp's room can be scrolled into view when it changes.
  const roomOfMacro = useMemo(() => {
    const map = new Map<MacroId, MacroId>();
    for (const room of layout.rooms) {
      for (const variant of room.variants) map.set(variant.macro, room.macro);
    }
    return map;
  }, [layout]);

  // Collapsed by default: the map shows what the replay walks. Unvisited variants, unvisited rooms
  // and the fold counts sit behind one button, which is the difference between a map and a diagram.
  const shown = useMemo(() => {
    const rooms: { room: RoomLayout; variants: RoomVariant[] }[] = [];
    for (const room of layout.rooms) {
      const variants = fullGraph ? room.variants : room.variants.filter((variant) => variant.visited);
      if (fullGraph || variants.length > 0 || findingRooms.has(room.macro)) rooms.push({ room, variants });
    }
    return rooms;
  }, [fullGraph, layout, findingRooms]);

  const drawnNodes = useMemo(
    () =>
      new Set(shown.flatMap(({ variants }) => variants.flatMap((variant) => variant.tiles.map((tile) => tile.node)))),
    [shown],
  );

  const currentRoom = current === undefined ? undefined : roomOfMacro.get(current.macro);

  // The lamp's mood: it gutters while the wisp stands in a trapped room, and burns full once a
  // completed journey reaches its last step. Both are decoration over facts the trace list states.
  const sealed =
    currentRoom !== undefined && layout.markers.some((marker) => marker.kind === 'trap' && marker.room === currentRoom);
  const solved = step >= trace.steps.length && layout.markers.some((marker) => marker.kind === 'completed');
  const lampReach = Math.ceil(Math.hypot(layout.width, layout.height)) + LAMP_LIT;

  // (a) On every replay step, bring the wisp into view inside the maze pane — and only there. The
  // pane is scrolled by the target's overflow rather than with scrollIntoView, which would also
  // scroll the document: on a phone that pulled the visitor out of the hero, and once the replay
  // autoplays it would do so on every tick. The tile is the target, not its room: a room holding 15
  // focus stops is taller than a phone's scroll window, so scrolling to the room's nearest edge can
  // still leave the wisp off-screen.
  const currentNodeForScroll = current?.node;
  useEffect(() => {
    const viewport = viewportRef.current;
    if (viewport === null || currentNodeForScroll === undefined) return;
    const tile = viewport.querySelector(`[data-testid="maze-tile"][data-node="${currentNodeForScroll}"]`);
    const room =
      currentRoom === undefined
        ? null
        : viewport.querySelector(`[data-testid="maze-room"][data-room="${currentRoom}"]`);
    const target = tile ?? room;
    if (target === null) return;
    // Keep the focused tile's outline clear of the fog bands, not merely inside the box.
    revealWithin(viewport, target, reducedMotion ? 'auto' : 'smooth', { x: FOG_X, y: FOG_Y, outline: 3 });
  }, [currentNodeForScroll, currentRoom, step, reducedMotion, fullGraph]);

  // A different trace is a different story: the disclosure goes back to its default collapsed state
  // rather than landing the next task fully expanded.
  useEffect(() => {
    setFullGraph(false);
  }, [trace]);

  // Fog edges: read the viewport's own geometry after every step, fold toggle and resize. Only the
  // sides that can still scroll get a strip, so a maze that fits shows none.
  useEffect(() => {
    const element = viewportRef.current;
    if (element === null) return;
    const update = () => {
      const viewportRect = element.getBoundingClientRect();
      const tile =
        currentNodeForScroll === undefined
          ? null
          : element.querySelector(`[data-testid="maze-tile"][data-node="${currentNodeForScroll}"]`);
      const tileRect = tile?.getBoundingClientRect();
      // The tile's outline sits 3px outside its box; include it so the ring is never fogged.
      const outline =
        tileRect === null || tileRect === undefined
          ? null
          : {
              top: tileRect.top - 3,
              bottom: tileRect.bottom + 3,
              left: tileRect.left - 3,
              right: tileRect.right + 3,
            };
      const covers = (band: { top: number; bottom: number; left: number; right: number }) =>
        outline !== null &&
        outline.left < band.right &&
        outline.right > band.left &&
        outline.top < band.bottom &&
        outline.bottom > band.top;
      const horizontal = { left: viewportRect.left, right: viewportRect.right };
      const vertical = { top: viewportRect.top, bottom: viewportRect.bottom };
      const reach = {
        top: element.scrollTop > 1,
        bottom: element.scrollTop + element.clientHeight < element.scrollHeight - 1,
        left: element.scrollLeft > 1,
        right: element.scrollLeft + element.clientWidth < element.scrollWidth - 1,
      };
      const covered = {
        top: covers({ ...horizontal, top: vertical.top, bottom: vertical.top + FOG_Y }),
        bottom: covers({ ...horizontal, top: vertical.bottom - FOG_Y, bottom: vertical.bottom }),
        left: covers({ ...vertical, left: horizontal.left, right: horizontal.left + FOG_X }),
        right: covers({ ...vertical, left: horizontal.right - FOG_X, right: horizontal.right }),
      };
      const show = {
        top: reach.top && !covered.top,
        bottom: reach.bottom && !covered.bottom,
        left: reach.left && !covered.left,
        right: reach.right && !covered.right,
      };
      // A strip hidden because the tile is under it is flagged so the CSS drops its transition:
      // fading it out would keep painting over the tile's outline.
      const instant = {
        top: reach.top && covered.top,
        bottom: reach.bottom && covered.bottom,
        left: reach.left && covered.left,
        right: reach.right && covered.right,
      };
      const same = (a: typeof show, b: typeof show) =>
        a.top === b.top && a.bottom === b.bottom && a.left === b.left && a.right === b.right;
      setFog((previous) => (same(previous, show) ? previous : show));
      setFogInstant((previous) => (same(previous, instant) ? previous : instant));
    };
    update();
    element.addEventListener('scroll', update, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(element);
    window.addEventListener('resize', update);
    return () => {
      element.removeEventListener('scroll', update);
      observer?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [step, fullGraph, trace, currentNodeForScroll]);

  const fogAttrs = {
    'data-fog-top': fog.top ? 'true' : 'false',
    'data-fog-bottom': fog.bottom ? 'true' : 'false',
    'data-fog-left': fog.left ? 'true' : 'false',
    'data-fog-right': fog.right ? 'true' : 'false',
    'data-fog-instant-top': fogInstant.top ? 'true' : 'false',
    'data-fog-instant-bottom': fogInstant.bottom ? 'true' : 'false',
    'data-fog-instant-left': fogInstant.left ? 'true' : 'false',
    'data-fog-instant-right': fogInstant.right ? 'true' : 'false',
  };

  const trail = useMemo(
    () =>
      trailNodes(trace, step)
        .map((node) => layout.tiles.get(node))
        .filter(
          (tile, index, all): tile is TileLayout =>
            tile !== undefined &&
            tile.node !== currentNode &&
            drawnNodes.has(tile.node) &&
            all.findIndex((candidate) => candidate?.node === tile.node) === index,
        ),
    [layout, trace, step, currentNode, drawnNodes],
  );
  const tail = trail.slice(-3);
  // The string retraces the recorded route, revisits included (the dots above are one per tile);
  // only back-to-back repeats collapse, since a press that stays put draws no segment.
  const route = useMemo(() => {
    const tiles = [...trailNodes(trace, step).map((node) => layout.tiles.get(node)), current].filter(
      (tile): tile is TileLayout => tile !== undefined && drawnNodes.has(tile.node),
    );
    return tiles.filter((tile, index) => index === 0 || tiles[index - 1]!.node !== tile.node);
  }, [layout, trace, step, current, drawnNodes]);
  const string = current === undefined || route.length < 2 ? null : stringGeometry(route);
  // A trail dot sits where the string first touches its tile; pins follow the route, not the trail.
  const pinOf = new Map<NodeId, { x: number; y: number }>();
  route.forEach((tile, index) => {
    const pin = string?.pins[index];
    if (pin !== undefined && !pinOf.has(tile.node)) pinOf.set(tile.node, pin);
  });
  const connectors = layout.connectors.filter(
    (connector) => drawnNodes.has(connector.from) && drawnNodes.has(connector.to),
  );
  const roomWord = shown.length === 1 ? 'room' : 'rooms';
  // Collapsed, scrolling cannot reveal what is behind the toggle, so the label says so (#122). The
  // toggle does not draw everything either: the per-room cap (MAX_VARIANTS_PER_ROOM) still folds the
  // rest into badges, so the label separates positions the toggle draws from positions it only summarises.
  const drawnWhenFull = useMemo(
    () =>
      new Set(
        layout.rooms.flatMap((room) => room.variants.flatMap((variant) => variant.tiles.map((tile) => tile.node))),
      ),
    [layout],
  );
  const hiddenNodes = fullGraph ? [] : Object.keys(trace.nodes).filter((node) => !drawnNodes.has(node));
  const hiddenCount = hiddenNodes.length;
  const foldedCount = hiddenNodes.filter((node) => !drawnWhenFull.has(node)).length;
  const revealCount = hiddenCount - foldedCount;
  const positions = (n: number) => `${n} focus position${n === 1 ? '' : 's'}`;
  const scrollNote = 'Scroll inside this region to see the rooms drawn.';
  let hiddenNote = '';
  if (revealCount > 0 && foldedCount === 0) {
    hiddenNote = `${positions(revealCount)} ${revealCount === 1 ? 'is' : 'are'} not drawn; press Show full graph to draw ${revealCount === 1 ? 'it' : 'them'}.`;
  } else if (revealCount > 0) {
    hiddenNote = `${positions(hiddenCount)} ${hiddenCount === 1 ? 'is' : 'are'} not drawn; press Show full graph to draw ${revealCount} of them. The other ${foldedCount} stay folded into summaries.`;
  } else if (foldedCount > 0) {
    hiddenNote = `${positions(foldedCount)} ${foldedCount === 1 ? 'is' : 'are'} folded into summaries and not drawn; Show full graph does not draw ${foldedCount === 1 ? 'it' : 'them'}.`;
  }
  const viewportLabel =
    hiddenCount === 0
      ? `Maze map, ${shown.length} of ${layout.rooms.length} ${roomWord}. Scroll inside this region to see every room.`
      : `Maze map, ${shown.length} of ${layout.rooms.length} ${roomWord}. ${hiddenNote} ${scrollNote}`;

  return (
    <div className={styles.frame} data-testid="maze-frame">
      <div className={styles.toolbar}>
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={fullGraph}
          aria-controls={graphId}
          data-testid="maze-full-graph-toggle"
          onClick={() => setFullGraph((shownOnce) => !shownOnce)}
        >
          Show full graph
        </button>
        <p className={styles.toggleHint}>
          {fullGraph
            ? 'Showing every room the explorer found, including the parts this replay never reached.'
            : 'Showing the rooms this replay walks into. The rest of the graph is hidden.'}
        </p>
      </div>

      <div className={styles.fogWrap} data-testid="maze-fog" {...fogAttrs}>
        <div
          id={graphId}
          ref={viewportRef}
          className={styles.viewport}
          data-testid="maze-viewport"
          data-rooms={shown.length}
          data-full-graph={fullGraph ? 'true' : 'false'}
          tabIndex={0}
          role="group"
          aria-label={viewportLabel}
        >
          <svg
            className={styles.maze}
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            preserveAspectRatio="xMidYMid meet"
            role="img"
            aria-labelledby="maze-title"
            aria-describedby="trace-list"
            data-testid="maze-svg"
            data-step={step}
            data-current-node={currentNode ?? ''}
            style={{ minWidth: layout.width }}
          >
            <title id="maze-title">{layout.summary}</title>
            {/* The trap room's red hatching (.roomTrap fills with it). One maze per page, so a fixed id. */}
            <defs>
              <pattern
                id="maze-hatch"
                width="10"
                height="10"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <line x1="0" y1="0" x2="0" y2="10" className={styles.hatchLine} />
              </pattern>
              {/* The night around the lamp: clear inside LAMP_LIT, then a soft fall to the room's dark. */}
              <radialGradient id="maze-lamp-dark">
                <stop offset="0" className={styles.lampClear} />
                <stop offset={LAMP_LIT / lampReach} className={styles.lampClear} />
                <stop offset={(LAMP_LIT * 2.2) / lampReach} className={styles.lampDark} />
                <stop offset="1" className={styles.lampDark} />
              </radialGradient>
              <radialGradient id="maze-lamp-under">
                <stop offset="0" className={styles.lampClear} />
                <stop offset={LAMP_LIT / lampReach} className={styles.lampClear} />
                <stop offset={(LAMP_LIT * 2.6) / lampReach} className={styles.lampDeep} />
                <stop offset="1" className={styles.lampDeep} />
              </radialGradient>
              {/* The stops live here in <defs>, outside the lamp group, so the sealed tint is keyed on
                  the gradient itself. */}
              <radialGradient id="maze-lamp-glow" className={sealed ? styles.glowSealed : undefined}>
                <stop offset="0" className={styles.glowCore} />
                <stop offset="1" className={styles.glowEdge} />
              </radialGradient>
            </defs>

            {/* Under the cards: the plan's floor falls into deep night away from the lamp, and the
                red string runs between the tiles. Tiles are opaque paper drawn on top, so neither
                ever sits over a tile's words. */}
            {current === undefined ? null : (
              <g
                data-testid="maze-lamp-under"
                data-solved={solved ? 'true' : 'false'}
                data-animated={reducedMotion ? 'false' : 'true'}
                className={styles.lamp}
                style={{ transform: `translate(${current.x + current.w / 2}px, ${current.y + current.h / 2}px)` }}
                aria-hidden="true"
              >
                <circle r={lampReach} fill="url(#maze-lamp-under)" className={styles.lampNight} />
              </g>
            )}
            {string === null ? null : (
              <path data-testid="maze-string" d={string.d} className={styles.string} aria-hidden="true" />
            )}

            {shown.map(({ room, variants }) => (
              <Room
                key={room.macro}
                room={room}
                variants={variants}
                markers={layout.markers.filter((marker) => marker.room === room.macro)}
                current={current}
                backwards={backwards}
                fullGraph={fullGraph}
              />
            ))}

            <g data-testid="maze-connectors">
              {connectors.map((connector) => (
                <Connector key={`${connector.from}->${connector.to}`} connector={connector} />
              ))}
            </g>

            {current === undefined ? null : (
              <g
                data-testid="maze-lamp"
                data-sealed={sealed ? 'true' : 'false'}
                data-solved={solved ? 'true' : 'false'}
                data-animated={reducedMotion ? 'false' : 'true'}
                className={styles.lamp}
                style={{ transform: `translate(${current.x + current.w / 2}px, ${current.y + current.h / 2}px)` }}
                aria-hidden="true"
              >
                <circle r={lampReach} fill="url(#maze-lamp-dark)" className={styles.lampNight} />
                <circle r={LAMP_LIT * 1.15} fill="url(#maze-lamp-glow)" className={styles.lampGlow} />
              </g>
            )}

            <g data-testid="maze-trail" aria-hidden="true">
              {trail.map((tile, index) => {
                const pin = pinOf.get(tile.node) ?? { x: tile.x + tile.w / 2, y: tile.y + tile.h / 2 };
                return (
                  <g key={`${tile.node}-${index}`}>
                    <circle cx={pin.x} cy={pin.y} r={4} className={styles.trail} data-node={tile.node} />
                  </g>
                );
              })}
            </g>

            <g data-testid="wisp-tail" aria-hidden="true">
              {tail.map((tile, index) => {
                const weight = (index + 1) / (tail.length + 1);
                return (
                  <circle
                    key={`${tile.node}-tail-${index}`}
                    cx={tile.x + tile.w / 2}
                    cy={tile.y + tile.h / 2}
                    r={4 + weight * 6}
                    className={styles.wispTail}
                    style={{ opacity: 0.08 + weight * 0.14 }}
                  />
                );
              })}
            </g>

            {current === undefined ? null : (
              <g
                data-testid="wisp"
                data-node={current.node}
                data-macro={current.macro}
                data-animated={reducedMotion ? 'false' : 'true'}
                className={styles.wisp}
                // A CSS transform (not the SVG attribute) so the 380 ms transition in the stylesheet
                // can carry the wisp between tiles; under reduced motion there is no transition.
                style={{ transform: `translate(${current.x + current.w / 2}px, ${current.y + current.h / 2}px)` }}
                aria-hidden="true"
              >
                <circle r={26} className={styles.halo} />
                <circle r={11} className={styles.core} />
              </g>
            )}
          </svg>
        </div>
        <div className={styles.fogTop} aria-hidden="true" />
        <div className={styles.fogBottom} aria-hidden="true" />
        <div className={styles.fogLeft} aria-hidden="true" />
        <div className={styles.fogRight} aria-hidden="true" />
      </div>
    </div>
  );
}
