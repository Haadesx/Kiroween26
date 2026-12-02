// AT2 — Haunted Settings uses a correct native <dialog>: an intentional focus loop with a real
// Escape exit, and never a trap. The completed replay must be what reveals "Settings saved": the
// page does not show it on load, so the finding is evidence of a real keyboard action.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright';
import { explore } from '../../src/explore.js';
import { pressKey, visibleText } from '../../src/recorder/index.js';
import { navigable, readTask } from './harness.js';

const TEST_TIMEOUT = 120_000;

describe('AT2 — Haunted Settings', () => {
  let browser: Browser;

  beforeAll(async () => {
    browser = await chromium.launch();
  }, TEST_TIMEOUT);

  afterAll(async () => {
    await browser.close();
  });

  it(
    'is an intentional-loop with zero traps, and its completed replay reveals "Settings saved"',
    async () => {
      const task = navigable(await readTask('haunted-settings'));
      const trace = await explore(browser, task);

      expect(trace.stats.truncated).toBe(false);
      expect(trace.findings.filter((finding) => finding.kind === 'trap')).toHaveLength(0);
      const loops = trace.findings.filter((finding) => finding.kind === 'intentional-loop');
      expect(loops.length).toBeGreaterThanOrEqual(1);
      expect(loops[0]!.container).toBe('Choose your familiar');

      const completed = trace.findings.find((finding) => finding.kind === 'completed');
      expect(completed).toBeDefined();
      const context = await browser.newContext();
      try {
        const page = await context.newPage();
        await page.goto(task.startUrl, { waitUntil: 'load' });
        expect(await visibleText(page)).not.toContain('Settings saved');
        for (const key of completed!.replay) await pressKey(page, key);
        expect(await visibleText(page)).toContain('Settings saved');
      } finally {
        await context.close();
      }
    },
    TEST_TIMEOUT,
  );
});
