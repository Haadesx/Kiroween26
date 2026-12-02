import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { FindingKind, Trace } from '@tabquest/core';
import {
  layoutMaze,
  nodeAtStep,
  trailNodes,
  BADGE_H,
  ROOM_PAD,
  TILE_GAP,
  type ConnectorLayout,
  type MarkerLayout,
  type RoomLayout,
  type RoomVariant,
  type TileLayout,
} from './layout';
import styles from './Maze.module.css';

export interface MazeProps {
  trace: Trace;
  /** 1-based step currently shown; 0 means before the first press (wisp on the start node). */
  step: number;
  reducedMotion: boolean;
}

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
  const tiles = room.tiles.length === 1 ? 'tile' : 'tiles';
  const kind = room.dialog === null ? 'page' : `dialog "${room.dialog}"`;
  const ghosts = room.tiles.filter((tile) => tile.ghost).length;
  const ghostNote = ghosts === 0 ? '' : `, ${ghosts} with no visible focus indicator`;
  const variants =
    room.variants.length <= 1 ? '' : `, ${room.variants.length} variant${room.variants.length === 1 ? '' : 's'}`;
  const folded =
    room.hiddenVariants === 0
      ? ''
      : `, ${room.hiddenVariants} near-duplicate variant${room.hiddenVariants === 1 ? '' : 's'} folded`;
  return `Room "${room.label}" (${kind}${variants}): ${room.tiles.length} ${tiles}${ghostNote}${folded}.`;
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

/** Cobweb in a room corner: two strands and three sagging threads, drawn up-left. */
function Cobweb({ x, y, flipY = false }: { x: number; y: number; flipY?: boolean }) {
  return (
    <g className={styles.cobweb} aria-hidden="true" transform={`translate(${x} ${y})${flipY ? ' scale(1,-1)' : ''}`}>
      <path d="M0 0 h-40 M0 0 v40 M0 0 L-34 34" />
      <path d="M-14 0 Q-10 10 0 14" />
      <path d="M-26 0 Q-18 18 0 26" />
      <path d="M-36 0 Q-26 26 0 36" />
    </g>
  );
}

/** A sconce on the room frame: bracket, cup, flame. The flame flickers only when allowed. */
function Sconce({ x, y }: { x: number; y: number }) {
  return (
    <g className={styles.sconce} aria-hidden="true" transform={`translate(${x} ${y})`}>
      <path className={styles.sconceBracket} d="M0 -6 v10 M-5 -6 h10" />
      <path className={styles.sconceCup} d="M-5 -6 h10 l-2 6 h-6 z" />
      <path className={styles.sconceFlame} d="M0 -16 c3 4 4.5 6.5 4.5 9a4.5 4.5 0 1 1-9 0c0-2.5 1.5-5 4.5-9z" />
    </g>
  );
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

/** The trap is carved into the room: a large circle-slash rune with its own blood glow. */
function TrapSigil({ marker }: { marker: MarkerLayout }) {
  const rune = marker.rune;
  if (rune === undefined) return null;
  const { cx: x, cy: y, r } = rune;
  return (
    <MarkerFrame marker={marker}>
      <circle cx={x} cy={y} r={r + 26} className={styles.trapGlow} aria-hidden="true" />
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
      <text x={x} y={y + r + 24} textAnchor="middle" className={styles.trapLabel}>
        {marker.label}
      </text>
    </MarkerFrame>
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
            UNREACHABLE
          </text>
        </g>
      )}
      <g transform={`translate(${marker.x + marker.w - 22} ${marker.y + 18})`}>
        <g transform="scale(0.8)">
          <MarkerIcon kind="blocked" />
        </g>
      </g>
      <text
        x={marker.x + (stone === undefined ? BADGE_TEXT_X : stone.w + 26)}
        y={marker.y + 26}
        className={styles.badgeText}
      >
        {marker.label}
      </text>
      {marker.label2 === undefined ? null : (
        <text
          x={marker.x + (stone === undefined ? BADGE_TEXT_X : stone.w + 26)}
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
              <circle r={13} className={styles.lanternGlow} />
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

function Tile({ tile, current }: { tile: TileLayout; current: boolean }) {
  const lineHeight = 15;
  const firstLineY = tile.y + 30;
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
      {tile.labelLines.map((line, index) => (
        <text key={line + index} x={tile.x + 12} y={firstLineY + index * lineHeight} className={styles.tileName}>
          {line}
        </text>
      ))}
      <text x={tile.x + 12} y={tile.y + tile.h - 12} className={styles.tileMeta}>
        {tile.ghost ? `${tile.meta} · no visible focus` : tile.meta}
      </text>
    </g>
  );
}

function Variant({
  variant,
  showLabel,
  markers,
  current,
}: {
  variant: RoomVariant;
  showLabel: boolean;
  markers: MarkerLayout[];
  current: TileLayout | undefined;
}) {
  return (
    <g data-testid="maze-variant" data-macro={variant.macro} data-visited={variant.visited ? 'true' : 'false'}>
      <title>{`${variant.label}${variant.visited ? '' : ', never replayed'}`}</title>
      {showLabel ? (
        <text x={variant.x} y={variant.y - 7} className={styles.variantLabel}>
          {variant.label}
          {variant.visited ? '' : ' · not replayed'}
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
        <Tile key={tile.node} tile={tile} current={tile.node === current?.node} />
      ))}
    </g>
  );
}

function Room({
  room,
  markers,
  current,
}: {
  room: RoomLayout;
  markers: MarkerLayout[];
  current: TileLayout | undefined;
}) {
  const firstVariant = room.variants[0];
  const tilesTop = firstVariant?.y ?? room.y + ROOM_PAD;
  const tilesBottom = room.tiles.reduce((bottom, tile) => Math.max(bottom, tile.y + tile.h), tilesTop);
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
      <rect
        x={room.x + 5}
        y={room.y + 5}
        width={room.w - 10}
        height={room.h - 10}
        rx={10}
        className={styles.roomInset}
        aria-hidden="true"
      />
      {[
        [room.x + 5, room.y + 5],
        [room.x + room.w - 5, room.y + 5],
        [room.x + 5, room.y + room.h - 5],
        [room.x + room.w - 5, room.y + room.h - 5],
      ].map(([x, y]) => (
        <rect
          key={`${x}-${y}`}
          x={(x ?? 0) - 7}
          y={(y ?? 0) - 7}
          width={14}
          height={14}
          rx={3}
          className={styles.stoneBlock}
          aria-hidden="true"
        />
      ))}
      <Cobweb x={room.x + room.w - 8} y={room.y + room.h - 8} flipY />
      {room.kinds.includes('trap') ? (
        <g className={styles.drips} aria-hidden="true">
          {[0.16, 0.44, 0.72].map((fraction, index) => (
            <rect
              key={fraction}
              x={room.x + room.w * fraction}
              y={room.y + 2}
              width={5}
              height={18}
              rx={2.5}
              className={styles.drip}
              style={{ animationDelay: `${index * 2.3}s` }}
            />
          ))}
        </g>
      ) : null}
      <ellipse
        cx={room.x + room.w / 2}
        cy={(tilesTop + tilesBottom) / 2}
        rx={room.w / 2 - ROOM_PAD - 6}
        ry={(tilesBottom - tilesTop) / 2 + 8}
        className={styles.roomFog}
        aria-hidden="true"
      />
      <text x={room.x + ROOM_PAD} y={room.y + ROOM_PAD + 16} className={styles.roomLabel}>
        {room.label}
      </text>
      <text x={room.x + ROOM_PAD} y={room.y + ROOM_PAD + 33} className={styles.roomMeta}>
        {room.dialog === null ? 'page' : 'dialog'} · {room.tiles.length} {room.tiles.length === 1 ? 'tile' : 'tiles'}
        {room.variants.length > 1 ? ` · ${room.variants.length} rings` : ''}
      </text>
      <Sconce x={room.x + room.w - ROOM_PAD - 6} y={room.y + ROOM_PAD + 10} />
      {room.variants.map((variant) => (
        <Variant
          key={variant.macro}
          variant={variant}
          showLabel={room.variants.length > 1}
          markers={markers}
          current={current}
        />
      ))}
      {room.closesRing ? (
        <g>
          <title>Tab from the last tile returns to the first: the ring closes.</title>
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
      {room.hiddenVariants > 0 ? (
        <g data-testid="maze-folded" data-room={room.macro} data-count={room.hiddenVariants}>
          <title>
            {`${room.hiddenVariants} near-duplicate variant${room.hiddenVariants === 1 ? '' : 's'} of "${room.label}" folded: ${room.hiddenNodes} focus position${room.hiddenNodes === 1 ? '' : 's'} with no replay step. The trace list still has every step.`}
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
            +{room.hiddenVariants} variants · {room.hiddenNodes} tiles folded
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
 * The haunted maze: one panelled room per macro state, one tile per focusable node, a will-o'-wisp
 * on the node focus stands on at `step`, and a tail for the last three presses. Macros that share a
 * dialog and URL are one room with variant rings, so a real 87-node trace stays readable; the viewport
 * scrolls (and is focusable) rather than shrinking the type. Every group carries a `<title>`; the
 * trace list next to it is the full text equivalent.
 */
export function Maze({ trace, step, reducedMotion }: MazeProps) {
  const layout = useMemo(() => layoutMaze(trace), [trace]);
  const currentNode = nodeAtStep(trace, step);
  const current = currentNode === null ? undefined : layout.tiles.get(currentNode);
  const trail = useMemo(
    () =>
      trailNodes(trace, step)
        .map((node) => layout.tiles.get(node))
        .filter(
          (tile, index, all): tile is TileLayout =>
            tile !== undefined &&
            tile.node !== currentNode &&
            all.findIndex((candidate) => candidate?.node === tile.node) === index,
        ),
    [layout, trace, step, currentNode],
  );
  const tail = trail.slice(-3);

  // The maze owns its scroll region unless the shell already wraps it in one (#74). Detecting the
  // ancestor keeps exactly one focusable scroller whichever branch lands first, instead of a
  // deployed state with zero or two.
  const viewport = useRef<HTMLDivElement>(null);
  const [nested, setNested] = useState(false);
  useEffect(() => {
    // A shell region is either the one wp6 ships (data-testid) or any ancestor that is already a
    // scroll container. Only the presence of such an ancestor matters, never its size.
    let node = viewport.current?.parentElement ?? null;
    while (node !== null && node !== document.body) {
      const style = window.getComputedStyle(node);
      const scrolls = /(auto|scroll)/.test(`${style.overflowX} ${style.overflowY}`);
      if (node.getAttribute('data-testid') === 'maze-scroll' || scrolls) {
        setNested(true);
        return;
      }
      node = node.parentElement;
    }
    setNested(false);
  }, []);
  const scrollable = !nested;

  return (
    <div
      ref={viewport}
      className={styles.viewport}
      data-testid="maze-viewport"
      data-rooms={layout.rooms.length}
      data-scrollable={scrollable ? 'true' : 'false'}
      tabIndex={scrollable ? 0 : undefined}
      role={scrollable ? 'group' : undefined}
      aria-label={
        scrollable
          ? `Maze map, ${layout.rooms.length} room${layout.rooms.length === 1 ? '' : 's'}. Scroll inside this region to see every room.`
          : undefined
      }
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

        {layout.rooms.map((room) => (
          <Room
            key={room.macro}
            room={room}
            markers={layout.markers.filter((marker) => marker.room === room.macro)}
            current={current}
          />
        ))}

        <g data-testid="maze-connectors">
          {layout.connectors.map((connector) => (
            <Connector key={`${connector.from}->${connector.to}`} connector={connector} />
          ))}
        </g>

        <g data-testid="maze-trail" aria-hidden="true">
          {trail.map((tile, index) => (
            <g key={`${tile.node}-${index}`}>
              <circle cx={tile.x + tile.w / 2} cy={tile.y + tile.h / 2} r={4} className={styles.trail} />
            </g>
          ))}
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
            transform={`translate(${current.x + current.w / 2} ${current.y + current.h / 2})`}
            aria-hidden="true"
          >
            <circle r={40} className={styles.haloOuter} />
            <circle r={26} className={styles.halo} />
            <circle r={11} className={styles.core} />
            <path d="M0 -20 C8 -10, 8 2, 0 7 C-8 2, -8 -10, 0 -20 Z" className={styles.flame} />
          </g>
        )}
      </svg>
    </div>
  );
}
