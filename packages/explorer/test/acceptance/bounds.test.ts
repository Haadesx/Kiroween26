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
import type { ExploreBounds, MacroId, TaskSpec, Trace } from '@tabquest/core';
import { explore } from '../../src/explore.js';
import { domSignature } from '../../src/recorder/index.js';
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

/** Fewest macro-to-macro edges from `start` to each macro (0-1 BFS: an in-macro edge costs 0). */
function macroDepths(trace: Trace, start: MacroId): Map<MacroId, number> {
  const macroOf = (node: string): MacroId => trace.nodes[node]!.macro;
  const depth = new Map<MacroId, number>([[start, 0]]);
  const deque: MacroId[] = [start];
  while (deque.length > 0) {
    const current = deque.shift()!;
    const here = depth.get(current)!;
    for (const edge of trace.edges) {
      if (macroOf(edge.from) !== current) continue;
      const target = macroOf(edge.to);
      const cost = target === current ? 0 : 1;
      const known = depth.get(target);
      if (known !== undefined && known <= here + cost) continue;
      depth.set(target, here + cost);
      if (cost === 0) deque.unshift(target);
      else deque.push(target);
    }
  }
  return depth;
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
    'maxDepth: 1 - truncated, no trap, every macro within 1 macro hop of the start',
    async () => {
      const bounds = { maxDepth: 1 };
      const trace = await explore(browser, tightened(task, bounds));
      await expectTruncatedWithoutTrap(trace);
      const start = await startMacro(browser, task);
      const depths = macroDepths(trace, start);
      for (const macro of Object.keys(trace.macros)) {
        const depth = depths.get(macro);
        expect(depth, `macro ${macro} is not reachable from the start macro ${start}`).toBeDefined();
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
