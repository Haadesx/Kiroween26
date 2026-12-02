// FROZEN CONTRACTS (G-04). Changing this file needs both humans' OK, a Decision entry in GOAL.md,
// a matching Kiro design.md update, and a refreshed .orchestra/contracts.sha (`pnpm check:contracts`).

export type Key = 'Tab' | 'Shift+Tab' | 'Enter' | 'Space' | 'Escape';

export interface FocusSnapshot {
  selector: string;
  role: string | null;
  name: string;
  tag: string;
  /** Accessible name of the enclosing open <dialog> / [role=dialog][aria-modal=true]. */
  inDialog: string | null;
  rect: { x: number; y: number; w: number; h: number } | null;
  visibleFocus: boolean;
  isBody: boolean;
}

export interface DomSignature {
  url: string;
  openDialogs: string[];
  expanded: string[];
  focusableHash: string;
}

/** hash(DomSignature) */
export type MacroId = string;
/** `${MacroId}#${focusIndex}` */
export type NodeId = string;

export interface Edge {
  from: NodeId;
  key: Key;
  to: NodeId;
}

/** Defaults 40 / 80 / 25 / 90000. */
export interface ExploreBounds {
  maxMacroStates: number;
  maxTabRing: number;
  maxDepth: number;
  timeoutMs: number;
}

export type Predicate =
  | { type: 'textVisible'; text: string }
  | { type: 'urlMatches'; pattern: string }
  | { type: 'focused'; role: string; name: string }
  | { type: 'all'; of: Predicate[] }
  | { type: 'any'; of: Predicate[] };

export interface TaskSpec {
  id: string;
  title: string;
  startUrl: string;
  goal: Predicate;
  keys: Key[];
  bounds: ExploreBounds;
}

export type FindingKind = 'trap' | 'blocked' | 'intentional-loop' | 'completed' | 'focus-lost';

export interface Finding {
  kind: FindingKind;
  nodes: NodeId[];
  container: string | null;
  replay: Key[];
  explanation: string;
}

export interface Trace {
  schema: 'tabquest.trace/v1';
  task: TaskSpec;
  recordedAt: string;
  engine: 'playwright';
  browser: string;
  nodes: Record<NodeId, { macro: MacroId; focus: FocusSnapshot }>;
  macros: Record<MacroId, DomSignature>;
  edges: Edge[];
  steps: { i: number; key: Key; node: NodeId; t: number }[];
  findings: Finding[];
  stats: { macroStates: number; nodes: number; presses: number; ms: number; truncated: boolean };
}

// Core API (Kiro implements; stub.ts provides placeholders until then)
export interface CoreApi {
  stateHash(sig: DomSignature): MacroId;
  buildGraph(nodes: Trace['nodes'], edges: Edge[]): Graph;
  scc(g: Graph): NodeId[][];
  classify(
    g: Graph,
    start: NodeId,
    goalNodes: Set<NodeId>,
    nodes: Trace['nodes'],
    truncated: boolean,
  ): Finding[];
  evaluate(p: Predicate, ctx: PredicateContext): boolean;
  shortestReplay(g: Graph, from: NodeId, to: NodeId): Key[] | null;
}

export interface Graph {
  out: Map<NodeId, Edge[]>;
  nodes: Set<NodeId>;
}

export interface PredicateContext {
  url: string;
  visibleText: string;
  focus: FocusSnapshot;
}

export const DEFAULT_BOUNDS: ExploreBounds = {
  maxMacroStates: 40,
  maxTabRing: 80,
  maxDepth: 25,
  timeoutMs: 90000,
};
