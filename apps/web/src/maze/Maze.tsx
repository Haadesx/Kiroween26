import { useMemo } from 'react';
import type { FindingKind, Trace } from '@tabquest/core';
import {
  layoutMaze,
  nodeAtStep,
  trailNodes,
  ROOM_PAD,
  TILE_GAP,
  type ConnectorLayout,
  type MarkerLayout,
  type RoomLayout,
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
const BADGE_TEXT_X = 26;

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
  return `Room "${room.label}" (${kind}): ${room.tiles.length} ${tiles}.`;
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
      segments.push(`M${from.x + from.w} ${fromY} h8 V${from.y + from.h + TILE_GAP / 2} H${to.x - 8} V${toY} H${to.x}`);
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

function MarkerBadge({ marker }: { marker: MarkerLayout }) {
  return (
    <g data-testid="finding-marker" data-kind={marker.kind} data-room={marker.room} data-label={marker.label}>
      <title>{marker.title}</title>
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
    </g>
  );
}

function MarkerDecor({ marker }: { marker: MarkerLayout }) {
  return (
    <g aria-hidden="true" data-testid="finding-decor" data-kind={marker.kind}>
      {marker.ellipse === undefined ? null : (
        <ellipse
          cx={marker.ellipse.cx}
          cy={marker.ellipse.cy}
          rx={marker.ellipse.rx}
          ry={marker.ellipse.ry}
          className={styles.loopWard}
        />
      )}
      {marker.fog === undefined ? null : (
        <ellipse
          cx={marker.fog.cx}
          cy={marker.fog.cy}
          rx={marker.fog.rx}
          ry={marker.fog.ry}
          className={styles.fogPatch}
        />
      )}
      {marker.path === undefined ? null : <path d={marker.path} className={styles.lanternPath} />}
      {marker.door === undefined ? null : (
        <>
          <rect
            x={marker.door.x}
            y={marker.door.y}
            width={marker.door.w}
            height={marker.door.h}
            rx={2}
            className={styles.exitDoor}
          />
          <circle
            cx={marker.door.x + marker.door.w - 4}
            cy={marker.door.y + marker.door.h / 2}
            r={1.6}
            className={styles.exitDoor}
          />
        </>
      )}
    </g>
  );
}

function Tile({ tile, current }: { tile: TileLayout; current: boolean }) {
  return (
    <g data-testid="maze-tile" data-node={tile.node} data-x={tile.x} data-y={tile.y}>
      <title>{tile.title}</title>
      <rect
        x={tile.x}
        y={tile.y}
        width={tile.w}
        height={tile.h}
        rx={6}
        className={cx(styles.tile, tile.leftover && styles.tileLeftover, current && styles.tileCurrent)}
      />
      <text x={tile.x + 10} y={tile.y + 26} className={styles.tileName}>
        {tile.label}
      </text>
      <text x={tile.x + 10} y={tile.y + 45} className={styles.tileMeta}>
        {tile.meta}
      </text>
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
  return (
    <g data-testid="maze-room" data-room={room.macro} data-label={room.label}>
      <title>{roomTitle(room)}</title>
      <rect x={room.x} y={room.y} width={room.w} height={room.h} rx={12} className={cx(styles.room, roomTint(room))} />
      <rect
        x={room.x + 5}
        y={room.y + 5}
        width={room.w - 10}
        height={room.h - 10}
        rx={8}
        className={styles.roomInset}
        aria-hidden="true"
      />
      <text x={room.x + ROOM_PAD} y={room.y + ROOM_PAD + 14} className={styles.roomLabel}>
        {room.label}
      </text>
      <text x={room.x + ROOM_PAD} y={room.y + ROOM_PAD + 29} className={styles.roomMeta}>
        {room.dialog === null ? 'page' : 'dialog'} · {room.tiles.length} {room.tiles.length === 1 ? 'tile' : 'tiles'}
      </text>
      <path d={corridorPath(room.tiles)} className={styles.corridor} aria-hidden="true" />
      {room.tiles.map((tile) => (
        <Tile key={tile.node} tile={tile} current={tile.node === current?.node} />
      ))}
      {room.closesRing ? (
        <g>
          <title>Tab from the last tile returns to the first: the ring closes.</title>
          <text x={room.x + room.w - ROOM_PAD} y={room.y + ROOM_PAD + 14} textAnchor="end" className={styles.ringEnd}>
            Tab ↺
          </text>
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
 * The haunted maze: one panel per macro state, one tile per focusable node, and a will-o'-wisp on
 * the node focus stands on at `step`. Every group carries a `<title>`; the trace list next to it is
 * the full text equivalent, and nothing here is focusable.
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

  return (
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
            <circle cx={tile.x + tile.w - 9} cy={tile.y + tile.h - 9} r={3.5} className={styles.trail} />
          </g>
        ))}
      </g>

      {layout.markers.map((marker, index) => (
        <MarkerDecor key={`decor-${marker.kind}-${index}`} marker={marker} />
      ))}

      {current === undefined ? null : (
        <g
          data-testid="wisp"
          data-node={current.node}
          data-animated={reducedMotion ? 'false' : 'true'}
          className={styles.wisp}
          transform={`translate(${current.x + current.w / 2} ${current.y + current.h / 2})`}
          aria-hidden="true"
        >
          <circle r={20} className={styles.halo} />
          <circle r={8} className={styles.core} />
          <path d="M0 -15 C6 -7, 6 1, 0 5 C-6 1, -6 -7, 0 -15 Z" className={styles.flame} />
        </g>
      )}
    </svg>
  );
}
