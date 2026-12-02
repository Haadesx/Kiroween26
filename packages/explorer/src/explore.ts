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
import type { DomSignature, Edge, Finding, Key, MacroId, NodeId, TaskSpec, Trace } from '@tabquest/core';
import { domSignature, pressKey, snapshotFocus, visibleText } from './recorder/index.js';
import { ExplorationTimeout, withFreshPage } from './reset.js';

type NodeEntry = Trace['nodes'][NodeId];
type Steps = Trace['steps'];

interface MacroState {
  id: MacroId;
  depth: number;
  /** Focus selectors in NodeId index order; the index is stable within a macro. */
  selectors: string[];
  indexBySelector: Map<string, number>;
  nodeIds: NodeId[];
  walked: boolean;
  queued: boolean;
  probed: Set<string>;
}

interface Located {
  macro: MacroId;
  node: NodeId;
}

interface ReverseMismatch {
  macro: MacroId;
  from: NodeId;
  expected: NodeId;
  actual: NodeId;
}

export async function explore(browser: Browser, task: TaskSpec): Promise<Trace> {
  const { bounds } = task;
  const allowed = new Set<Key>(task.keys);
  // A task audits one fixture, not wherever a link happens to point. Keys that navigate outside the
  // start URL's directory are recorded as a leaf and never explored, so a footer link can't drag the
  // graph into another fixture (issue #10) or off the site.
  const startPath = new URL(task.startUrl).pathname;
  const scope = startPath.slice(0, startPath.lastIndexOf('/') + 1);
  const nodes = new Map<NodeId, NodeEntry>();
  const macros = new Map<MacroId, DomSignature>();
  const edges: Edge[] = [];
  const edgeKeys = new Set<string>();
  const states = new Map<MacroId, MacroState>();
  const goalNodes = new Set<NodeId>();
  const mismatches: ReverseMismatch[] = [];
  const queue: Located[] = [];
  let presses = 0;
  let truncated = false;
  let timedOut = false;
  let startNode = '';
  const startedAt = performance.now();
  const deadline = startedAt + bounds.timeoutMs;

  function outOfTime(): boolean {
    if (performance.now() < deadline) return false;
    truncated = true;
    timedOut = true;
    return true;
  }

  function nodeTable(): Trace['nodes'] {
    return Object.fromEntries(nodes);
  }

  /** True when the current document is outside the task's start directory. */
  function leavesScope(page: Page): boolean {
    return !new URL(page.url()).pathname.startsWith(scope);
  }

  function ensureState(id: MacroId, depth: number): MacroState {
    const existing = states.get(id);
    if (existing) return existing;
    const state: MacroState = {
      id,
      depth,
      selectors: [],
      indexBySelector: new Map(),
      nodeIds: [],
      walked: false,
      queued: false,
      probed: new Set(),
    };
    states.set(id, state);
    return state;
  }

  function focusOf(node: NodeId): NodeEntry['focus'] {
    return nodes.get(node)!.focus;
  }

  function enqueue(item: Located): void {
    const state = states.get(item.macro);
    if (!state || state.queued) return;
    state.queued = true;
    queue.push(item);
  }

  function addEdge(from: NodeId, key: Key, to: NodeId): void {
    const marker = `${from}\u0000${key}\u0000${to}`;
    if (edgeKeys.has(marker)) return;
    edgeKeys.add(marker);
    edges.push({ from, key, to });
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
   * Read the page, register the macro and focus position, and evaluate the task goal.
   * Returns null when a bound (macro cap, node cap, depth, or caller) forbids new state; the
   * caller then discards the observation so no ghost node or edge enters the trace.
   */
  async function locate(
    page: Page,
    depth: number,
    canAddMacro: boolean,
    observedFocus?: NodeEntry['focus'],
    evaluateGoal = true,
  ): Promise<Located | null> {
    const signature = await domSignature(page);
    const id = core.stateHash(signature);
    if (!states.has(id) && (!canAddMacro || depth > bounds.maxDepth || macros.size >= bounds.maxMacroStates)) {
      truncated = true;
      return null;
    }
    const focus = observedFocus ?? (await snapshotFocus(page));
    // An out-of-scope page is recorded as evidence of the navigation, not audited: the goal there
    // is not this task's goal, so evaluating it would report a completion the audit did not make.
    const goal =
      evaluateGoal && core.evaluate(task.goal, { url: page.url(), visibleText: await visibleText(page), focus });
    if (!macros.has(id)) macros.set(id, signature);
    const state = ensureState(id, depth);
    let index = state.indexBySelector.get(focus.selector);
    if (index === undefined) {
      if (state.selectors.length >= bounds.maxTabRing) {
        truncated = true;
        return null;
      }
      index = state.selectors.length;
      state.selectors.push(focus.selector);
      state.indexBySelector.set(focus.selector, index);
    }
    const node = `${id}#${index}`;
    if (!state.nodeIds.includes(node)) state.nodeIds.push(node);
    if (!nodes.has(node)) nodes.set(node, { macro: id, focus });
    if (goal) goalNodes.add(node);
    return { macro: id, node };
  }

  /** Read-only lookup used to validate a replay; a miss means the graph is incomplete. */
  async function existingNode(page: Page, observedFocus?: NodeEntry['focus']): Promise<NodeId | null> {
    const id = core.stateHash(await domSignature(page));
    const state = states.get(id);
    if (!state) return null;
    const focus = observedFocus ?? (await snapshotFocus(page));
    const index = state.indexBySelector.get(focus.selector);
    return index === undefined ? null : `${id}#${index}`;
  }

  /**
   * A press that left the task's directory is recorded as one leaf node and edge — evidence that
   * the control navigates — but the page behind it is never read for goals or explored further.
   */
  async function recordOutside(
    page: Page,
    depth: number,
    canAddMacro: boolean,
    from: NodeId,
    key: Key,
    focus: NodeEntry['focus'],
  ): Promise<void> {
    const outside = await locate(page, depth, canAddMacro, focus, false);
    if (outside !== null) addEdge(from, key, outside.node);
  }

  async function walkRing(state: MacroState, entry: NodeId): Promise<void> {
    if (!allowed.has('Tab')) return;
    if (outOfTime()) return;
    const prefix = shortestTo(entry);
    if (prefix === null) {
      truncated = true;
      return;
    }
    await withFreshPage(browser, task.startUrl, deadline, async (page) => {
      await replayKeys(page, prefix);
      if ((await existingNode(page)) !== entry) {
        truncated = true;
        return;
      }
      const seen = new Set<string>([focusOf(entry).selector]);
      let current = entry;
      for (let step = 0; step < bounds.maxTabRing; step++) {
        if (outOfTime()) return;
        const focus = await press(page, 'Tab');
        if (leavesScope(page)) {
          await recordOutside(page, state.depth + 1, state.depth < bounds.maxDepth, current, 'Tab', focus);
          return;
        }
        const next = await locate(page, state.depth + 1, state.depth < bounds.maxDepth, focus);
        if (next === null) return;
        addEdge(current, 'Tab', next.node);
        if (next.macro !== state.id) {
          // Tab changed the macro (a real page change); this macro's ring did not close.
          enqueue(next);
          return;
        }
        const selector = focusOf(next.node).selector;
        if (seen.has(selector)) return;
        seen.add(selector);
        current = next.node;
      }
      // maxTabRing hit without a repeat: the ring was never fully observed.
      truncated = true;
    });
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
      if ((await existingNode(page)) !== entry) {
        truncated = true;
        return;
      }
      const visited = new Set<NodeId>([entry]);
      let current = entry;
      for (let step = 0; step < bounds.maxTabRing; step++) {
        if (outOfTime()) return;
        const expected = incoming.get(current);
        const focus = await press(page, 'Shift+Tab');
        if (leavesScope(page)) {
          await recordOutside(page, state.depth + 1, state.depth < bounds.maxDepth, current, 'Shift+Tab', focus);
          return;
        }
        const next = await locate(page, state.depth + 1, state.depth < bounds.maxDepth, focus);
        if (next === null) return;
        addEdge(current, 'Shift+Tab', next.node);
        if (expected !== undefined && next.node !== expected) {
          mismatches.push({ macro: state.id, from: current, expected, actual: next.node });
        }
        if (next.macro !== state.id) {
          enqueue(next);
          return;
        }
        if (next.node === entry || visited.has(next.node)) return;
        visited.add(next.node);
        current = next.node;
      }
      truncated = true;
    });
  }

  async function probeKey(state: MacroState, source: NodeId, key: Key, canAddMacro: boolean): Promise<void> {
    if (outOfTime()) return;
    const prefix = shortestTo(source);
    if (prefix === null) {
      truncated = true;
      return;
    }
    await withFreshPage(browser, task.startUrl, deadline, async (page) => {
      await replayKeys(page, prefix);
      if ((await existingNode(page)) !== source) {
        truncated = true;
        return;
      }
      if (outOfTime()) return;
      const focus = await press(page, key);
      if (leavesScope(page)) {
        await recordOutside(page, state.depth + 1, canAddMacro, source, key, focus);
        return;
      }
      const after = await locate(page, state.depth + 1, canAddMacro, focus);
      if (after === null) return;
      addEdge(source, key, after.node);
      if (after.macro !== state.id) enqueue(after);
    });
  }

  async function probeMacro(state: MacroState): Promise<void> {
    const probeKeys = task.keys.filter((key) => key === 'Enter' || key === 'Space' || key === 'Escape');
    if (probeKeys.length === 0) return;
    const canAddMacro = state.depth < bounds.maxDepth;
    // state.nodeIds can grow while probing (a key may move focus inside the same macro); the
    // index loop picks those up too, and maxTabRing bounds the growth.
    for (let index = 0; index < state.nodeIds.length; index++) {
      const source = state.nodeIds[index]!;
      for (const key of probeKeys) {
        if (outOfTime()) return;
        const marker = `${source}\u0000${key}`;
        if (state.probed.has(marker)) continue;
        state.probed.add(marker);
        await probeKey(state, source, key, canAddMacro);
        if (timedOut) return;
      }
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
   * reverse-ring mismatch is disclosed inside the findings that cover that macro. Core still
   * decides every finding kind; this only appends observed evidence.
   */
  function attachReverseMismatches(raw: Finding[]): Finding[] {
    const findings = raw.map((finding) => ({
      ...finding,
      nodes: [...finding.nodes],
      replay: [...finding.replay],
    }));
    const byMacro = new Map<MacroId, ReverseMismatch[]>();
    for (const mismatch of mismatches) {
      const list = byMacro.get(mismatch.macro) ?? [];
      list.push(mismatch);
      byMacro.set(mismatch.macro, list);
    }
    for (const [macro, list] of byMacro) {
      const detail = list
        .map(
          (mismatch) =>
            `Shift+Tab from ${label(mismatch.from)} reached ${label(mismatch.actual)} but the Tab ring predicts ${label(mismatch.expected)}`,
        )
        .join('; ');
      const recipients = findings.filter((finding) => finding.nodes.some((node) => nodes.get(node)?.macro === macro));
      for (const finding of recipients.length > 0 ? recipients : findings.slice(0, 1)) {
        finding.explanation = `${finding.explanation} Reverse-ring mismatch: ${detail}.`;
      }
    }
    return findings;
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
        if ((await existingNode(page)) !== startNode) return;
        const startedAtStep = performance.now();
        for (let index = 0; index < path.length; index++) {
          const key = path[index]!;
          const focus = await press(page, key);
          const node = await existingNode(page, focus);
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
  const initial = await withFreshPage(browser, task.startUrl, deadline, (page) => locate(page, 0, true));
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
      await walkRing(state, item.node);
      if (!timedOut) await walkReverse(state, item.node);
      if (!timedOut) await probeMacro(state);
    }
  } catch (error) {
    if (!(error instanceof ExplorationTimeout)) throw error;
    truncated = true;
  }

  const table = nodeTable();
  const graph = core.buildGraph(table, edges);
  const findings = attachReverseMismatches(core.classify(graph, startNode, goalNodes, table, truncated));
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
