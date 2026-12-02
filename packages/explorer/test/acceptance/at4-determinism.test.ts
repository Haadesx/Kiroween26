// AT4 — five runs of each task must produce identical node sets, edge sets and findings.
// Each run is a full exploration in its own browser contexts; the wall-clock numbers are ignored.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright';
import { explore } from '../../src/explore.js';
import { canonical, navigable, readTask } from './harness.js';

const TEST_TIMEOUT = 900_000;
const RUNS = 5;

describe('AT4 — determinism', () => {
  let browser: Browser;

  beforeAll(async () => {
    browser = await chromium.launch();
  }, TEST_TIMEOUT);

  afterAll(async () => {
    await browser.close();
  });

  for (const id of ['cursed-checkout', 'haunted-settings', 'cursed-checkout-fixed']) {
    it(
      `${id}: ${RUNS} runs give identical node, edge and finding sets`,
      async () => {
        const task = navigable(await readTask(id));
        const runs: string[] = [];
        for (let run = 0; run < RUNS; run++) {
          const trace = await explore(browser, task);
          // A truncated run has no verdict to compare; it must not silently pass determinism.
          expect(trace.stats.truncated, `${id} run ${run + 1} was truncated`).toBe(false);
          runs.push(canonical(trace));
        }
        expect(new Set(runs).size).toBe(1);
      },
      TEST_TIMEOUT,
    );
  }
});
