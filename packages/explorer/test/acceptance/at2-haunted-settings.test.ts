// AT2 — Haunted Settings uses a correct native <dialog>: an intentional focus loop with a real
// Escape exit, and never a trap.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright';
import { explore } from '../../src/explore.js';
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
    'is an intentional-loop with zero traps',
    async () => {
      const trace = await explore(browser, navigable(await readTask('haunted-settings')));

      expect(trace.findings.filter((finding) => finding.kind === 'trap')).toHaveLength(0);
      const loops = trace.findings.filter((finding) => finding.kind === 'intentional-loop');
      expect(loops.length).toBeGreaterThanOrEqual(1);
      expect(loops[0]!.container).toBe('Choose your familiar');
    },
    TEST_TIMEOUT,
  );
});
