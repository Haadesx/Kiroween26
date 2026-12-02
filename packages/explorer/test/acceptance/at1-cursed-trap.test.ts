// AT1 — Cursed Checkout must report exactly one trap, in "Join the Coven", within 90 s and without
// truncation, and that trap's replay must reproduce it from a fresh context. The explorer also finds
// the unreachable "Place order" control as `blocked`; AT1 allows that, so it is asserted, not banned.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright';
import { explore } from '../../src/explore.js';
import { pressKey, snapshotFocus } from '../../src/recorder/index.js';
import { navigable, readTask } from './harness.js';

const TEST_TIMEOUT = 120_000;

describe('AT1 — Cursed Checkout', () => {
  let browser: Browser;

  beforeAll(async () => {
    browser = await chromium.launch();
  }, TEST_TIMEOUT);

  afterAll(async () => {
    await browser.close();
  });

  it(
    'is one trap in "Join the Coven", replayable in ≤15 keys, inside 90 s and not truncated',
    async () => {
      const task = navigable(await readTask('cursed-checkout'));
      const trace = await explore(browser, task);

      const traps = trace.findings.filter((finding) => finding.kind === 'trap');
      expect(traps).toHaveLength(1);
      const trap = traps[0]!;
      expect(trap.container).toBe('Join the Coven');
      expect(trap.replay.length).toBeLessThanOrEqual(15);
      expect(trace.stats.truncated).toBe(false);
      expect(trace.stats.ms).toBeLessThanOrEqual(90_000);

      // AT1 allows whatever blocked finding the explorer reaches (today: the fake "Place order").
      // Do not pin the count to the current cart: a fixture change could legitimately add another.
      const blocked = trace.findings.filter((finding) => finding.kind === 'blocked');
      expect(blocked.length).toBeLessThanOrEqual(1);
      if (blocked[0] !== undefined) {
        expect(blocked[0].explanation).toContain('target is likely not keyboard-focusable');
      }

      // Replay the trap in a fresh context: it must land inside the dialog and stay there.
      const context = await browser.newContext();
      try {
        const page = await context.newPage();
        await page.goto(task.startUrl, { waitUntil: 'load' });
        for (const key of trap.replay) await pressKey(page, key);
        expect((await snapshotFocus(page)).inDialog).toBe('Join the Coven');
        for (let press = 0; press < 4; press++) {
          expect((await pressKey(page, 'Tab')).inDialog).toBe('Join the Coven');
        }
        // Escape is swallowed by the fixture, so the trap holds for the full key set.
        expect((await pressKey(page, 'Escape')).inDialog).toBe('Join the Coven');
      } finally {
        await context.close();
      }
    },
    TEST_TIMEOUT,
  );
});
