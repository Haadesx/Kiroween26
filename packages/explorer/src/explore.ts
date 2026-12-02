// G-20 · two-level bounded keyboard explorer. Codex lane; no other agent writes this file.
//
// Level 1 (per macro state = DOM signature): Tab from the state's entry focus until a focus
// repeats or maxTabRing is hit, recording every edge. Then walk Shift+Tab and compare it with
// the reverse of the recorded Tab ring.
// Level 2: for every allowed Enter/Space/Escape probe, open a fresh BrowserContext, replay the
// shortest path we already know to that node, validate that the replay lands on it, press the
// key and enqueue unseen macro states in breadth-first order.
//
// Semantics of the bounds (the kickoff only names them, so they are fixed here):
//   maxMacroStates — discovered macro states, including the start state.
//   maxTabRing     — presses in one ring walk, and focus positions stored per macro.
//   maxDepth       — macro-to-macro transitions (Tab/Shift+Tab that change the signature, or a
//                    probe) along the shortest path; ring presses inside a macro do not count.
//   timeoutMs      — whole run, wall clock, including the representative step replay.
// Everything is observed: an edge only exists if a real key press produced it, and a probe
// whose replay misses its source node marks the trace truncated instead of inventing an edge.
import type { Browser, Page } from 'playwright';
import { core } from '@tabquest/core';
import type { DomSignature, Edge, Finding, Graph, Key, MacroId, NodeId, TaskSpec, Trace } from '@tabquest/core';
import { domSignature, pressKey, snapshotFocus, visibleText } from './recorder/index.js';
import { ExplorationTimeout, withFreshPage } from './reset.js';

type NodeEntry = Trace['nodes'][NodeId];
type Steps = Trace['steps'];

interface MacroState {
  id: MacroId;
  depth: number;
  selectors: Set<string>;
  indexByFocus: Map<string, number>;
  nodeIds: NodeId[];
  walked: boolean;
  queued: boolean;
}

interface Located {
  macro: MacroId;
  node: NodeId;
}

interface Observation {
  signature: DomSignature;
  focus: NodeEntry['focus'];
  goal: boolean;
  key: string;
  timeOrigin: number;
}

interface ReverseMismatch {
  from: NodeId;
  expected: NodeId;
  actual: NodeId;
}

/** A focus position the recorder cannot see into (an iframe or a shadow host). */
interface FocusBoundary {
  node: NodeId;
  kind: 'iframe' | 'shadowRoot';
  /** The key that crossed the boundary, kept in the witness. */
  key: 'Tab' | 'Shift+Tab';
  replay: Key[];
}

export async function explore(browser: Browser, task: TaskSpec): Promise<Trace> {
  const { bounds } = task;
  const allowed = new Set<Key>(task.keys);
  const nodes = new Map<NodeId, NodeEntry>();
  const macros = new Map<MacroId, DomSignature>();
  const edges: Edge[] = [];
  const edgesByKey = new Map<string, Edge>();
  const sameDocumentEdges = new Set<Edge>();
  const states = new Map<MacroId, MacroState>();
  const goalNodes = new Set<NodeId>();
  const mismatches: ReverseMismatch[] = [];
  const queue: Located[] = [];
  let presses = 0;
  let truncated = false;
  let timedOut = false;
  let boundary: FocusBoundary | null = null;
  let startNode = '';
  const startedAt = performance.now();
  const deadline = startedAt + bounds.timeoutMs;

  function outOfTime(): boolean {
    if (performance.now() < deadline) return false;
    truncated = true;
    timedOut = true;
    return true;
  }

  /** Read through a function so TypeScript does not narrow the closure-assigned variable to null. */
  function boundaryNow(): FocusBoundary | null {
    return boundary;
  }

  function nodeTable(): Trace['nodes'] {
    return Object.fromEntries(nodes);
  }

  function ensureState(id: MacroId, depth: number): MacroState {
    const existing = states.get(id);
    if (existing) return existing;
    const state: MacroState = {
      id,
      depth,
      selectors: new Set(),
      indexByFocus: new Map(),
      nodeIds: [],
      walked: false,
      queued: false,
    };
    states.set(id, state);
    return state;
  }

  function enqueue(item: Located): void {
    const state = states.get(item.macro);
    if (!state || state.queued) return;
    state.queued = true;
    queue.push(item);
  }

  function addEdge(from: NodeId, key: Key, to: NodeId, sameDocument: boolean): void {
    const marker = `${from}\u0000${key}\u0000${to}`;
    let edge = edgesByKey.get(marker);
    if (edge === undefined) {
      edge = { from, key, to };
      edgesByKey.set(marker, edge);
      edges.push(edge);
    }
    const source = nodes.get(from)!;
    const target = nodes.get(to)!;
    if (sameDocument && !source.focus.isBody && target.focus.isBody && source.macro !== target.macro) {
      sameDocumentEdges.add(edge);
    }
  }

  function shortestTo(node: NodeId): Key[] | null {
    return core.shortestReplay(core.buildGraph(nodeTable(), edges), startNode, node);
  }

  async function press(page: Page, key: Key): Promise<NodeEntry['focus']> {
    const focus = await pressKey(page, key);
    presses += 1;
    return focus;
  }

  async function replayKeys(page: Page, keys: readonly Key[]): Promise<void> {
    for (const key of keys) await press(page, key);
  }

  /**
   * Why the recorder cannot follow a Tab: when focus stays on the same element, a tab that moved
   * into an iframe or a shadow root is invisible to it (document.activeElement is the iframe/host).
   * Returning the boundary lets the explorer say "inconclusive" instead of inventing a verdict.
   */
  async function focusBoundary(page: Page): Promise<'iframe' | 'shadowRoot' | null> {
    return page.evaluate<'iframe' | 'shadowRoot' | null>(() => {
      const active = document.activeElement;
      if (active === null) return null;
      if (active.tagName.toLowerCase() === 'iframe') return 'iframe';
      const host = active as HTMLElement;
      if (host.shadowRoot !== null && host.shadowRoot !== undefined) return 'shadowRoot';
      // A closed shadow root is invisible from the page (`shadowRoot` stays null). A focusable
      // custom element with no open root is the only signal left, so treat it as indeterminate.
      return host.tagName.includes('-') ? 'shadowRoot' : null;
    });
  }

  async function observe(page: Page, observedFocus?: NodeEntry['focus']): Promise<Observation> {
    const signature = await domSignature(page);
    const focus = observedFocus ?? (await snapshotFocus(page));
    // The time origin distinguishes document navigations without entering the trace or node identity.
    const [text, timeOrigin] = await Promise.all([visibleText(page), page.evaluate(() => performance.timeOrigin)]);
    const goal = core.evaluate(task.goal, { url: page.url(), visibleText: text, focus });
    // An inline update can satisfy the goal without moving focus or changing the DOM signature.
    return { signature, focus, goal, key: JSON.stringify([focus.selector, goal]), timeOrigin };
  }

  /**
   * Read the page, register the macro and focus position, and evaluate the task goal.
   * Returns null when a bound (macro cap, node cap, depth, or caller) forbids new state; the
   * caller then discards the observation so no ghost node or edge enters the trace.
   */
  function locate(observation: Observation, depth: number, canAddMacro: boolean): Located | null {
    const { signature, focus, goal, key } = observation;
    const id = core.stateHash(signature);
    if (!states.has(id) && (!canAddMacro || depth > bounds.maxDepth || macros.size >= bounds.maxMacroStates)) {
      truncated = true;
      return null;
    }
    if (!macros.has(id)) macros.set(id, signature);
    const state = ensureState(id, depth);
    let index = state.indexByFocus.get(key);
    if (index === undefined) {
      if (!state.selectors.has(focus.selector) && state.selectors.size >= bounds.maxTabRing) {
        truncated = true;
        return null;
      }
      index = state.indexByFocus.size;
      state.selectors.add(focus.selector);
      state.indexByFocus.set(key, index);
    }
    const node = `${id}#${index}`;
    if (!state.nodeIds.includes(node)) state.nodeIds.push(node);
    if (!nodes.has(node)) nodes.set(node, { macro: id, focus });
    if (goal) goalNodes.add(node);
    return { macro: id, node };
  }

  /** Read-only lookup used to validate a replay; a miss means the graph is incomplete. */
  function existingNode({ signature, key }: Observation): NodeId | null {
    const id = core.stateHash(signature);
    const state = states.get(id);
    if (!state) return null;
    const index = state.indexByFocus.get(key);
    return index === undefined ? null : `${id}#${index}`;
  }

  async function walkRing(state: MacroState, entry: NodeId): Promise<boolean> {
    if (!allowed.has('Tab')) return false;
    if (outOfTime()) return false;
    const prefix = shortestTo(entry);
    if (prefix === null) {
      truncated = true;
      return false;
    }
    let hitBoundary = false;
    await withFreshPage(browser, task.startUrl, deadline, async (page) => {
      await replayKeys(page, prefix);
      let previous = await observe(page);
      if (existingNode(previous) !== entry) {
        truncated = true;
        return;
      }
      const seen = new Set<NodeId>([entry]);
      let current = entry;
      for (let step = 0; step < bounds.maxTabRing; step++) {
        if (outOfTime()) return;
        const focus = await press(page, 'Tab');
        const observation = await observe(page, focus);
        const next = locate(observation, state.depth + 1, state.depth < bounds.maxDepth);
        if (next === null) return;
        addEdge(current, 'Tab', next.node, previous.timeOrigin === observation.timeOrigin);
        // A Tab that stays on the same element but entered its iframe/shadow root is invisible to
        // the recorder. Stop and disclose the boundary; a trap/blocked verdict here would be a lie.
        const boundaryKind = focus.selector === previous.focus.selector ? await focusBoundary(page) : null;
        if (boundaryKind !== null) {
          if (boundaryNow() === null) {
            boundary = { node: next.node, kind: boundaryKind, key: 'Tab', replay: [...(shortestTo(current) ?? []), 'Tab'] };
          }
          truncated = true;
          hitBoundary = true;
          return;
        }
        if (next.macro !== state.id) {
          // Tab changed the macro (a real page change); this macro's ring did not close.
          enqueue(next);
          return;
        }
        if (seen.has(next.node)) return;
        seen.add(next.node);
        current = next.node;
        previous = observation;
      }
      // maxTabRing hit without a repeat: the ring was never fully observed.
      truncated = true;
    });
    return hitBoundary;
  }

  async function walkReverse(state: MacroState, entry: NodeId): Promise<void> {
    if (!allowed.has('Shift+Tab')) return;
    if (outOfTime()) return;
    const prefix = shortestTo(entry);
    if (prefix === null) {
      truncated = true;
      return;
    }
    // Predicted reverse of the observed forward ring: the first Tab edge into each node.
    const inMacro = new Set(state.nodeIds);
    const incoming = new Map<NodeId, NodeId>();
    for (const edge of edges) {
      if (edge.key === 'Tab' && inMacro.has(edge.from) && inMacro.has(edge.to) && !incoming.has(edge.to)) {
        incoming.set(edge.to, edge.from);
      }
    }
    await withFreshPage(browser, task.startUrl, deadline, async (page) => {
      await replayKeys(page, prefix);
      let previous = await observe(page);
      if (existingNode(previous) !== entry) {
        truncated = true;
        return;
      }
      const visited = new Set<NodeId>([entry]);
      let current = entry;
      for (let step = 0; step < bounds.maxTabRing; step++) {
        if (outOfTime()) return;
        const expected = incoming.get(current);
        const focus = await press(page, 'Shift+Tab');
        const observation = await observe(page, focus);
        const next = locate(observation, state.depth + 1, state.depth < bounds.maxDepth);
        if (next === null) return;
        addEdge(current, 'Shift+Tab', next.node, previous.timeOrigin === observation.timeOrigin);
        const boundaryKind = focus.selector === previous.focus.selector ? await focusBoundary(page) : null;
        if (boundaryKind !== null) {
          if (boundaryNow() === null) {
            boundary = {
              node: next.node,
              kind: boundaryKind,
              key: 'Shift+Tab',
              replay: [...(shortestTo(current) ?? []), 'Shift+Tab'],
            };
          }
          truncated = true;
          return;
        }
        if (expected !== undefined && next.node !== expected) {
          mismatches.push({ from: current, expected, actual: next.node });
        }
        if (next.macro !== state.id) {
          enqueue(next);
          return;
        }
        if (next.node === entry || visited.has(next.node)) return;
        visited.add(next.node);
        current = next.node;
        previous = observation;
      }
      truncated = true;
    });
  }

  async function probeKey(source: NodeId, prefix: Key[], key: Key) {
    return withFreshPage(browser, task.startUrl, deadline, async (page) => {
      await replayKeys(page, prefix);
      const before = await observe(page);
      if (existingNode(before) !== source) return null;
      const focus = await press(page, key);
      const observation = await observe(page, focus);
      return { observation, sameDocument: before.timeOrigin === observation.timeOrigin };
    });
  }

  async function probeMacro(state: MacroState): Promise<void> {
    const probeKeys = [...allowed].filter((key) => key === 'Enter' || key === 'Space' || key === 'Escape');
    if (probeKeys.length === 0) return;
    const canAddMacro = state.depth < bounds.maxDepth;
    // A probe can discover another focus position in this macro. The array iterator visits it too.
    for (const source of state.nodeIds) {
      if (outOfTime()) return;
      const prefix = shortestTo(source);
      if (prefix === null) {
        truncated = true;
        continue;
      }
      // Each key gets its own context. Apply observations in task order so completion order cannot
      // affect node IDs, the macro queue or replay tie-breaking. Wait for every context to close.
      const results = await Promise.allSettled(probeKeys.map((key) => probeKey(source, prefix, key)));
      for (const [index, result] of results.entries()) {
        if (result.status === 'rejected') {
          if (!(result.reason instanceof ExplorationTimeout)) throw result.reason;
          truncated = true;
          timedOut = true;
          continue;
        }
        if (result.value === null) {
          truncated = true;
          continue;
        }
        const after = locate(result.value.observation, state.depth + 1, canAddMacro);
        if (after === null) continue;
        addEdge(source, probeKeys[index]!, after.node, result.value.sameDocument);
        if (after.macro !== state.id) enqueue(after);
      }
      if (timedOut) return;
    }
  }

  function label(node: NodeId): string {
    const entry = nodes.get(node);
    if (!entry) return `node ${node}`;
    const name = entry.focus.name.trim();
    return name.length > 0
      ? `'${name}' ${entry.focus.role ?? entry.focus.tag}`
      : `<${entry.focus.tag}> ${entry.focus.role ?? 'control'}`;
  }

  /**
   * The frozen Finding shape has no mismatch kind and the explorer must not invent one, so a
   * reverse-ring mismatch is disclosed inside the findings that cover that ring. Core still
   * decides every finding kind; this only appends observed evidence.
   */
  function attachReverseMismatches(findings: Finding[], foldedNodes: Map<number, Set<NodeId>>): Finding[] {
    return findings.map((finding, index) => {
      if (finding.kind !== 'trap' && finding.kind !== 'intentional-loop') return finding;
      const ring = foldedNodes.get(index) ?? new Set(finding.nodes);
      const detail = mismatches
        .filter(({ from }) => ring.has(from))
        .map(
          (mismatch) =>
            `Shift+Tab from ${label(mismatch.from)} reached ${label(mismatch.actual)} but the Tab ring predicts ${label(mismatch.expected)}`,
        )
        .join('; ');
      return detail ? { ...finding, explanation: `${finding.explanation} Reverse-ring mismatch: ${detail}.` } : finding;
    });
  }

  function dedupeDialogRings(findings: Finding[]): Finding[] {
    const output: Finding[] = [];
    const byDialog = new Map<string, number>();
    const foldedNodes = new Map<number, Set<NodeId>>();
    for (const finding of findings) {
      if ((finding.kind === 'trap' || finding.kind === 'intentional-loop') && finding.container !== null) {
        const entries = finding.nodes.map((node) => nodes.get(node)!);
        const urls = new Set(entries.map((entry) => macros.get(entry.macro)!.url));
        if (urls.size === 1) {
          const controls = entries.map(({ focus }) => JSON.stringify([focus.selector, focus.role, focus.name])).sort();
          const key = JSON.stringify([finding.kind, [...urls][0], finding.container, controls]);
          const index = byDialog.get(key);
          if (index !== undefined) {
            for (const node of finding.nodes) foldedNodes.get(index)!.add(node);
            if (finding.replay.length < output[index]!.replay.length) output[index] = finding;
            continue;
          }
          byDialog.set(key, output.length);
          foldedNodes.set(output.length, new Set(finding.nodes));
        }
      }
      output.push(finding);
    }
    return attachReverseMismatches(output, foldedNodes);
  }

  function sameDocumentFocusLoss(finding: Finding, graph: Graph): Finding[] {
    const candidates = new Set(finding.nodes);
    const lost = new Set<NodeId>();
    let replay: Key[] | undefined;
    for (const edge of sameDocumentEdges) {
      if (!candidates.has(edge.to)) continue;
      const prefix = core.shortestReplay(graph, startNode, edge.from);
      if (prefix === null) continue;
      lost.add(edge.to);
      if (replay === undefined || prefix.length < replay.length - 1) replay = [...prefix, edge.key];
    }
    return replay === undefined ? [] : [{ ...finding, nodes: finding.nodes.filter((node) => lost.has(node)), replay }];
  }

  function tabCycleFrom(start: NodeId): Key[] {
    const next = new Map<NodeId, NodeId>();
    for (const edge of edges) {
      if (edge.key === 'Tab' && !next.has(edge.from)) next.set(edge.from, edge.to);
    }
    const keys: Key[] = [];
    let current = start;
    for (let step = 0; step < bounds.maxTabRing; step++) {
      const target = next.get(current);
      if (target === undefined) break;
      keys.push('Tab');
      if (target === start) break;
      current = target;
    }
    return keys;
  }

  function representativePath(findings: Finding[]): Key[] {
    const completed = findings.find((finding) => finding.kind === 'completed');
    if (completed) return [...completed.replay];
    const trap = findings.find((finding) => finding.kind === 'trap');
    if (trap) {
      const first = trap.nodes[0];
      const path = first === undefined ? [...trap.replay] : [...trap.replay, ...tabCycleFrom(first)];
      if (allowed.has('Escape')) path.push('Escape');
      return path;
    }
    const loop = findings.find((finding) => finding.kind === 'intentional-loop');
    if (loop) return allowed.has('Escape') ? [...loop.replay, 'Escape'] : [...loop.replay];
    const blocked = findings.find((finding) => finding.kind === 'blocked');
    return blocked ? [...blocked.replay] : [];
  }

  /**
   * One continuous, real replay from the initial state. Exploration branches are never mixed
   * into this list: it drives a single fresh context and records where focus actually goes. A
   * step whose result is not a state the explorer already knows ends the list rather than
   * mislabeling a node.
   */
  async function recordSteps(findings: Finding[]): Promise<Steps> {
    const path = representativePath(findings);
    // A slow representative replay must not retroactively label the exploration graph truncated:
    // findings were classified from the graph above, so this only shortens the step list.
    if (path.length === 0 || performance.now() >= deadline) return [];
    const steps: Steps = [];
    try {
      await withFreshPage(browser, task.startUrl, deadline, async (page) => {
        if (existingNode(await observe(page)) !== startNode) return;
        const startedAtStep = performance.now();
        for (let index = 0; index < path.length; index++) {
          const key = path[index]!;
          const focus = await press(page, key);
          const node = existingNode(await observe(page, focus));
          if (node === null) break;
          steps.push({ i: index + 1, key, node, t: performance.now() - startedAtStep });
        }
      });
    } catch (error) {
      if (!(error instanceof ExplorationTimeout)) throw error;
    }
    return steps;
  }

  // Initial state, before any key press (the goal predicate is evaluated here too).
  const initial = await withFreshPage(browser, task.startUrl, deadline, async (page) => locate(await observe(page), 0, true));
  if (initial === null) {
    throw new Error('TabQuest explorer: could not record the initial state within the given bounds.');
  }
  startNode = initial.node;
  enqueue(initial);

  try {
    while (queue.length > 0) {
      if (outOfTime()) break;
      const item = queue.shift()!;
      const state = states.get(item.macro);
      if (!state || state.walked) continue;
      state.walked = true;
      const forwardBoundary = await walkRing(state, item.node);
      // A boundary stops the reverse walk of THIS macro, but later macros must still be explored:
      // a branch after the iframe can hold the only keyboard-operable completion.
      if (!timedOut && !forwardBoundary) await walkReverse(state, item.node);
      if (!timedOut) await probeMacro(state);
    }
  } catch (error) {
    if (!(error instanceof ExplorationTimeout)) throw error;
    truncated = true;
  }

  const table = nodeTable();
  const graph = core.buildGraph(table, edges);
  const rawFindings = core.classify(graph, startNode, goalNodes, table, truncated).flatMap((finding) => {
    if (finding.kind === 'focus-lost') return sameDocumentFocusLoss(finding, graph);
    // The top-level recorder cannot distinguish any two focus positions inside the same iframe.
    if (finding.kind === 'trap' && finding.nodes.every((node) => table[node]?.focus.tag === 'iframe')) return [];
    return [finding];
  });
  const findings = dedupeDialogRings(rawFindings);
  const foundBoundary = boundaryNow();
  if (foundBoundary !== null) {
    findings.push({
      kind: 'focus-lost',
      nodes: [foundBoundary.node],
      container: null,
      replay: foundBoundary.replay,
      explanation:
        foundBoundary.kind === 'iframe'
          ? `Exploration stopped at an iframe boundary: ${foundBoundary.key} left focus on ${label(foundBoundary.node)}, but the recorder cannot see inside the iframe; whether focus moved is indeterminate, so a trap or blocked verdict there would be unproven.`
          : `Exploration stopped at a shadow-root boundary: ${foundBoundary.key} left focus on ${label(foundBoundary.node)} (a shadow host), but the recorder cannot see inside the shadow root; whether focus moved is indeterminate, so a trap or blocked verdict there would be unproven.`,
    });
  }
  const steps = await recordSteps(findings);

  const stats = {
    macroStates: macros.size,
    nodes: nodes.size,
    presses,
    ms: performance.now() - startedAt,
    truncated,
  };

  const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  return {
    schema: 'tabquest.trace/v1',
    task,
    recordedAt: new Date().toISOString(),
    engine: 'playwright',
    browser: `${browser.browserType().name()} ${browser.version()}`,
    nodes: Object.fromEntries([...nodes.entries()].sort(([a], [b]) => compare(a, b))),
    macros: Object.fromEntries([...macros.entries()].sort(([a], [b]) => compare(a, b))),
    edges: [...edges].sort((a, b) => compare(a.from, b.from) || compare(a.key, b.key) || compare(a.to, b.to)),
    steps,
    findings,
    stats,
  };
}
