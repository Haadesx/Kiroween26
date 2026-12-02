// Regression for the AT1 root cause: while a modal is open the keyboard is scoped to it, so the
// background focusable set must not split the same dialog into several macro states. Without this,
// removing a cart item behind the promo produced one trap finding per copy of the same dialog.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright';
import { domSignature, installRecorder, stabilize } from '../src/recorder/index.js';

const TEST_TIMEOUT = 30_000;

describe('domSignature while a dialog is open', () => {
  let browser: Browser;
  let page: Page;

  beforeAll(async () => {
    browser = await chromium.launch();
    page = await browser.newPage();
    await installRecorder(page);
  }, TEST_TIMEOUT);

  afterAll(async () => {
    await browser.close();
  });

  it(
    'ignores background focusable changes but still sees the dialog change',
    async () => {
      await page.setContent(`<!doctype html><html lang="en"><body>
        <button id="background">Background</button>
        <div id="modal" role="dialog" aria-modal="true" aria-label="Join the Coven">
          <button id="inside">Join</button>
        </div>
        <script>document.getElementById('modal').hidden = false;</script>
      </body></html>`);
      await stabilize(page);

      const before = await domSignature(page);
      expect(before.openDialogs).toEqual(['Join the Coven']);

      // A background control disappears: the dialog is still the same keyboard state.
      await page.evaluate(() => document.getElementById('background')?.remove());
      await stabilize(page);
      expect(await domSignature(page)).toEqual(before);

      // A control inside the dialog appears: that is a different keyboard state.
      await page.evaluate(() => {
        const extra = document.createElement('button');
        extra.id = 'extra';
        extra.textContent = 'Extra';
        document.getElementById('modal')?.append(extra);
      });
      await stabilize(page);
      expect((await domSignature(page)).focusableHash).not.toBe(before.focusableHash);
    },
    TEST_TIMEOUT,
  );
});
