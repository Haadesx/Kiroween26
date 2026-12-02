// AT3 — the `?fixed=1` checkout must complete with a keyboard-only replay and report no trap or
// blocked finding. The replay is then run in a fresh context to prove it reaches "Order placed".
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright';
import { explore } from '../../src/explore.js';
import { pressKey, visibleText } from '../../src/recorder/index.js';
import { navigable, readTask } from './harness.js';

const TEST_TIMEOUT = 150_000;

describe('AT3 — Cursed Checkout (?fixed=1)', () => {
  let browser: Browser;

  beforeAll(async () => {
    browser = await chromium.launch();
  }, TEST_TIMEOUT);

  afterAll(async () => {
    await browser.close();
  });

  it(
    'completes keyboard-only with zero trap/blocked findings',
    async () => {
      const task = navigable(await readTask('cursed-checkout-fixed'));
      const trace = await explore(browser, task);

      expect(trace.findings.filter((finding) => finding.kind === 'trap')).toHaveLength(0);
      expect(trace.findings.filter((finding) => finding.kind === 'blocked')).toHaveLength(0);
      expect(trace.stats.truncated).toBe(false);
      const completed = trace.findings.find((finding) => finding.kind === 'completed');
      expect(completed).toBeDefined();
      expect(completed!.replay.length).toBeGreaterThan(0);

      const context = await browser.newContext();
      try {
        const page = await context.newPage();
        await page.goto(task.startUrl, { waitUntil: 'load' });
        for (const key of completed!.replay) await pressKey(page, key);
        expect(await visibleText(page)).toContain('Order placed');
      } finally {
        await context.close();
      }
    },
    TEST_TIMEOUT,
  );
});
