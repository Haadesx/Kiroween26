// Bounds - each exploration bound, tightened on its own on a real fixture, must stop the run, mark it
// truncated, keep its counts inside the bound and withhold the `trap` verdict (issue #4). The default
// bounds on the same task must not truncate, so the tightened bound is what did it.
//
// Cursed Checkout is the task because its full run has a trap: suppressing it is the claim under test.
// Bound values were chosen so the run gets past the start state (maxMacroStates 2 and maxDepth 1 both
// reach the promo modal) yet cannot gather full exit evidence.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { chromium, type Browser } from 'playwright';
import { core } from '@tabquest/core';
import type { ExploreBounds, MacroId, NodeId, TaskSpec, Trace } from '@tabquest/core';
import { explore } from '../../src/explore.js';
import { domSignature, pressKey } from '../../src/recorder/index.js';
import { withFreshPage } from '../../src/reset.js';
import { assertSchemaValid, navigable, readTask } from './harness.js';

const TEST_TIMEOUT = 120_000;

function tightened(task: TaskSpec, bounds: Partial<ExploreBounds>): TaskSpec {
  return { ...task, bounds: { ...task.bounds, ...bounds } };
}

/** The start macro, hashed from a fresh page the way the explorer does - not read from the trace. */
async function startMacro(browser: Browser, task: TaskSpec): Promise<MacroId> {
  // withFreshPage arms a setTimeout at the deadline, so it must be finite (Infinity overflows to 1 ms).
  const deadline = performance.now() + task.bounds.timeoutMs;
  return withFreshPage(browser, task.startUrl, deadline, async (page) => core.stateHash(await domSignature(page)));
}

/**
 * The trace's initial focus node: the explorer registers the fresh-page observation first, so it is
 * index 0 of the start macro (node ids are `${MacroId}#${focusIndex}`).
 */
function initialNode(trace: Trace, start: MacroId): NodeId {
  const node: NodeId = `${start}#0`;
  expect(trace.nodes[node], `initial node ${node} is missing from the trace`).toBeDefined();
  expect(trace.nodes[node]!.focus.isBody, `initial node ${node} is not the fresh-page <body>`).toBe(true);
  return node;
}

/**
 * Fewest macro-to-macro hops from `start` to every reachable focus NODE (0-1 BFS: an edge that stays
 * inside one macro costs 0, an edge into another macro costs 1). The search runs over node ids, not
 * macros, so a route has to leave a macro from the control it actually arrived at (or one reachable
 * from it inside that macro); collapsing to macros would let it arrive on one control and leave from
 * another that was never reachable, inventing shorter routes.
 */
function nodeHops(trace: Trace, start: NodeId): Map<NodeId, number> {
  const macroOf = (node: NodeId): MacroId => {
    const entry = trace.nodes[node];
    if (entry === undefined) throw new Error(`edge endpoint ${node} is not a node of the trace`);
    return entry.macro;
  };
  const outgoing = new Map<NodeId, NodeId[]>();
  for (const edge of trace.edges) {
    const targets = outgoing.get(edge.from) ?? [];
    targets.push(edge.to);
    outgoing.set(edge.from, targets);
  }
  const hops = new Map<NodeId, number>([[start, 0]]);
  const settled = new Set<NodeId>();
  const deque: NodeId[] = [start];
  while (deque.length > 0) {
    const current = deque.shift()!;
    // A node can be queued more than once (once per improvement); expand only its first, final pop.
    if (settled.has(current)) continue;
    settled.add(current);
    const here = hops.get(current)!;
    for (const target of outgoing.get(current) ?? []) {
      const cost = macroOf(target) === macroOf(current) ? 0 : 1;
      const known = hops.get(target);
      if (known !== undefined && known <= here + cost) continue;
      hops.set(target, here + cost);
      if (cost === 0) deque.unshift(target);
      else deque.push(target);
    }
  }
  return hops;
}

/** Per macro, the fewest hops over the nodes of that macro that are actually reachable from the start. */
function macroDepths(trace: Trace, start: NodeId): Map<MacroId, number> {
  const depths = new Map<MacroId, number>();
  for (const [node, hops] of nodeHops(trace, start)) {
    const macro = trace.nodes[node]!.macro;
    const known = depths.get(macro);
    if (known === undefined || hops < known) depths.set(macro, hops);
  }
  return depths;
}

async function expectTruncatedWithoutTrap(trace: Trace): Promise<void> {
  expect(trace.stats.truncated).toBe(true);
  expect(trace.findings.filter((finding) => finding.kind === 'trap')).toEqual([]);
  expect(Object.keys(trace.macros)).toHaveLength(trace.stats.macroStates);
  await assertSchemaValid(trace);
}

describe('Bounds - a tightened bound truncates and never asserts a trap', () => {
  let browser: Browser;
  let task: TaskSpec;

  beforeAll(async () => {
    browser = await chromium.launch();
    task = navigable(await readTask('cursed-checkout'));
  }, TEST_TIMEOUT);

  afterAll(async () => {
    await browser.close();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it(
    'default bounds: not truncated (the control for every case below)',
    async () => {
      const trace = await explore(browser, task);
      expect(trace.stats.truncated).toBe(false);
      expect(trace.findings.some((finding) => finding.kind === 'trap')).toBe(true);
      expect(trace.stats.macroStates).toBeGreaterThan(2);
    },
    TEST_TIMEOUT,
  );

  it(
    'maxMacroStates: 2 - truncated, no trap, at most 2 macro states',
    async () => {
      const bounds = { maxMacroStates: 2 };
      const trace = await explore(browser, tightened(task, bounds));
      await expectTruncatedWithoutTrap(trace);
      expect(trace.stats.macroStates).toBeLessThanOrEqual(bounds.maxMacroStates);
    },
    TEST_TIMEOUT,
  );

  it(
    'maxDepth: 1 - truncated, no trap, every macro within 1 macro hop of the initial node',
    async () => {
      const bounds = { maxDepth: 1 };
      const trace = await explore(browser, tightened(task, bounds));
      await expectTruncatedWithoutTrap(trace);
      const start = await startMacro(browser, task);
      const origin = initialNode(trace, start);
      const depths = macroDepths(trace, origin);
      for (const macro of Object.keys(trace.macros)) {
        const depth = depths.get(macro);
        expect(depth, `no node of macro ${macro} is reachable from the initial node ${origin}`).toBeDefined();
        expect(depth!).toBeLessThanOrEqual(bounds.maxDepth);
      }
      // The bound must actually allow a hop, or this case would only repeat maxMacroStates: 1.
      expect(Object.keys(trace.macros).length).toBeGreaterThan(1);
    },
    TEST_TIMEOUT,
  );

  it(
    'maxTabRing: 3 - truncated, no trap, at most 3 nodes and selectors per macro',
    async () => {
      const bounds = { maxTabRing: 3 };
      const trace = await explore(browser, tightened(task, bounds));
      await expectTruncatedWithoutTrap(trace);
      for (const macro of Object.keys(trace.macros)) {
        const entries = Object.values(trace.nodes).filter((node) => node.macro === macro);
        expect(entries.length).toBeLessThanOrEqual(bounds.maxTabRing);
        expect(new Set(entries.map((node) => node.focus.selector)).size).toBeLessThanOrEqual(bounds.maxTabRing);
      }
    },
    TEST_TIMEOUT,
  );

  it(
    'maxTabRing: 3 - the refused ring observation leaves no node and its press leaves no transition',
    async () => {
      // Requirement 4.6: a refused observation is discarded. The Tab ring from the fresh page fills
      // the start macro's three focus positions (body, then two controls), so the third Tab lands on
      // a fourth position that `locate` must refuse. Find that landing without reading the trace.
      const bounds = { maxTabRing: 3 };
      const bounded = tightened(task, bounds);
      const start = await startMacro(browser, task);
      const deadline = performance.now() + task.bounds.timeoutMs;
      const landings = await withFreshPage(browser, bounded.startUrl, deadline, async (page) => {
        const seen: { macro: MacroId; selector: string; isBody: boolean }[] = [];
        for (let pressed = 0; pressed < bounds.maxTabRing; pressed++) {
          const focus = await pressKey(page, 'Tab');
          seen.push({ macro: core.stateHash(await domSignature(page)), selector: focus.selector, isBody: focus.isBody });
        }
        return seen;
      });
      // The reverse walk from the initial body runs after the Tab ring has filled the positions, so
      // its first Shift+Tab is refused as well.
      const reverse = await withFreshPage(browser, bounded.startUrl, deadline, async (page) => {
        const focus = await pressKey(page, 'Shift+Tab');
        return { macro: core.stateHash(await domSignature(page)), selector: focus.selector, isBody: focus.isBody };
      });
      // Preconditions on the page, so the case below cannot pass vacuously.
      for (const landing of landings) {
        expect(landing.macro, `Tab to ${landing.selector} left the start macro`).toBe(start);
        expect(landing.isBody).toBe(false);
      }
      expect(new Set(landings.map((landing) => landing.selector)).size).toBe(bounds.maxTabRing);
      expect(reverse.macro, `Shift+Tab to ${reverse.selector} left the start macro`).toBe(start);
      expect(reverse.isBody).toBe(false);
      expect(landings.slice(0, 2).map((landing) => landing.selector)).not.toContain(reverse.selector);
      const [first, second, refused] = landings;

      const trace = await explore(browser, bounded);
      await expectTruncatedWithoutTrap(trace);
      const origin = initialNode(trace, start);
      const nodesAt = (selector: string): NodeId[] =>
        Object.entries(trace.nodes)
          .filter(([, node]) => node.macro === start && node.focus.selector === selector)
          .map(([id]) => id);
      const tabFrom = (from: NodeId) => trace.edges.filter((edge) => edge.from === from && edge.key === 'Tab');

      // The two accepted presses are recorded between nodes that are already in the trace.
      const [firstNode] = nodesAt(first!.selector);
      const [secondNode] = nodesAt(second!.selector);
      expect(firstNode, `no start-macro node for ${first!.selector}`).toBeDefined();
      expect(secondNode, `no start-macro node for ${second!.selector}`).toBeDefined();
      expect(tabFrom(origin).map((edge) => edge.to)).toEqual([firstNode]);
      expect(tabFrom(firstNode!).map((edge) => edge.to)).toEqual([secondNode]);

      // The refused observation is absent: no node for its focus position in the start macro.
      expect(nodesAt(refused!.selector)).toEqual([]);
      // Its press is absent too: no Tab edge leaves the known source node, so the refused landing
      // was not recorded as a transition to a new node or folded onto any node already in the trace.
      expect(tabFrom(secondNode!)).toEqual([]);
      // Same for the refused Shift+Tab from the initial node.
      expect(nodesAt(reverse.selector)).toEqual([]);
      expect(trace.edges.filter((edge) => edge.from === origin && edge.key === 'Shift+Tab')).toEqual([]);
      for (const edge of trace.edges) {
        expect(trace.nodes[edge.from], `edge source ${edge.from} is not a node`).toBeDefined();
        expect(trace.nodes[edge.to], `edge target ${edge.to} is not a node`).toBeDefined();
      }
    },
    TEST_TIMEOUT,
  );

  it(
    'timeoutMs: a deadline passed after the start state returns a truncated trace without a trap',
    async () => {
      // Deterministic, no sleep: shift the clock explore() reads past the deadline at a structural
      // point. Contexts 1-3 are the start state, the Tab ring and the Shift+Tab ring, always in that
      // order, so the jump always lands on the reverse walk whatever the machine speed.
      const realNow = performance.now.bind(performance);
      let offset = 0;
      vi.spyOn(performance, 'now').mockImplementation(() => realNow() + offset);
      let contexts = 0;
      const clocked = new Proxy(browser, {
        get(target, property) {
          const value: unknown = Reflect.get(target, property, target);
          if (property === 'newContext') {
            return (...args: Parameters<Browser['newContext']>) => {
              contexts += 1;
              if (contexts === 3) offset = task.bounds.timeoutMs + 1;
              return target.newContext(...args);
            };
          }
          return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value;
        },
      });

      const trace = await explore(clocked, task);
      expect(contexts).toBe(3);
      await expectTruncatedWithoutTrap(trace);
      expect(trace.steps).toEqual([]);
      expect(trace.stats.macroStates).toBe(1);
    },
    TEST_TIMEOUT,
  );
});
