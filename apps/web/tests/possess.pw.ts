import { existsSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test, type Page } from '@playwright/test';

/** The panel embeds the built fixture, so the suite needs `apps/fixtures/dist` on disk. */
const FIXTURES_DIST = fileURLToPath(new URL('../../fixtures/dist', import.meta.url));

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
};

/**
 * Serve `/fixtures/**` from the fixture build so the iframe is same-origin locally, exactly as
 * `scripts/build-site.mjs` copies it under `dist/fixtures/` for the deploy.
 */
async function serveFixtures(page: Page): Promise<void> {
  if (!existsSync(FIXTURES_DIST)) {
    throw new Error(`no fixture build at ${FIXTURES_DIST}; run \`pnpm --filter @tabquest/fixtures build\` first`);
  }

  await page.route('**/fixtures/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    const marker = '/fixtures/';
    const at = pathname.indexOf(marker);
    const rest = decodeURIComponent(at === -1 ? '' : pathname.slice(at + marker.length));
    const relative = rest === '' || rest.endsWith('/') ? `${rest}index.html` : rest;
    const file = resolve(FIXTURES_DIST, relative);

    if (!file.startsWith(FIXTURES_DIST) || !existsSync(file)) {
      await route.fulfill({ status: 404, body: `not found: ${relative}` });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: CONTENT_TYPES[extname(file)] ?? 'application/octet-stream',
      body: readFileSync(file),
    });
  });
}

test('possess: the visitor path grows with real keys, and the trap names itself', async ({ page }) => {
  await serveFixtures(page);
  await page.goto('/');

  const panel = page.getByTestId('possess-panel');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('Try the test shop yourself with Tab, Enter, Space and Escape');

  // Open the disclosure with the keyboard alone.
  const summary = panel.locator('summary');
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(panel.locator('details')).toHaveAttribute('open', '');

  const frame = page.frameLocator('[data-testid="possess-frame"]');
  await expect(frame.locator('#cart')).toBeVisible();

  const list = page.getByTestId('possess-path');
  await expect(list.locator('li')).toHaveCount(0);

  // The escape hatch sits before the iframe, so one Tab reaches it and the next enters the shop.
  await page.keyboard.press('Tab');
  const leave = page.getByRole('button', { name: 'Leave the demo' });
  await expect(leave).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(list.locator('li')).toHaveCount(1);
  await expect(list.locator('li').first()).toContainText('Your step 1: the keyboard on');

  // Shift+Tab from inside the fixture reaches the hatch (the visitor is not trapped yet).
  await page.keyboard.press('Shift+Tab');
  await expect(leave).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(list.locator('li')).toHaveCount(2);

  // Autorepeat must not count as a second press: a held key sends repeat: true. This synthetic
  // event only exercises that guard — every navigation above and below is a real key press.
  await page.evaluate(() => {
    const frame = document.querySelector<HTMLIFrameElement>('[data-testid="possess-frame"]');
    const doc = frame?.contentDocument;
    if (!doc) throw new Error('the fixture iframe has no document');
    (doc.activeElement ?? doc.body).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', repeat: true, bubbles: true }),
    );
  });
  await expect(page.getByTestId('possess-armed')).toHaveCount(0);

  // Walk to Checkout inside the iframe with real Tab presses, then open the promo.
  for (let press = 0; press < 12; press += 1) {
    const onCheckout = await page.evaluate(() => {
      const frameElement = document.querySelector<HTMLIFrameElement>('[data-testid="possess-frame"]');
      return frameElement?.contentDocument?.activeElement?.id === 'checkout';
    });
    if (onCheckout) {
      break;
    }
    await page.keyboard.press('Tab');
  }
  await page.keyboard.press('Enter');
  await expect(frame.locator('#promo-dialog')).toBeVisible();

  // Two presses cycle Email -> Join -> Email inside the dialog: a loop, not progress.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('possess-status')).toHaveText("You're stuck in Join the Coven: no key gets you out.");

  await expect(list).toHaveAttribute('aria-live', 'polite');
  await expect(list.locator('li').last()).toContainText('in dialog "Join the Coven"');

  // The demo's own way out, pressed from inside the trap: the fixture swallows the first Escape
  // (that is the bug on show) and the panel's capture listener takes the second.
  await page.keyboard.press('Escape');
  await expect(frame.locator('#promo-dialog')).toBeVisible();
  await expect(page.getByTestId('possess-armed')).toHaveText('Press Escape once more to leave the demo.');

  await page.keyboard.press('Escape');
  await expect(panel.locator('details')).not.toHaveAttribute('open', '');
  await expect(page.getByTestId('possess-frame')).toHaveCount(0);
  await expect(summary).toBeFocused();
  await expect(list.locator('li')).toHaveCount(0);
  await expect(page.getByTestId('possess-armed')).toHaveCount(0);
  await expect(page.getByTestId('possess-status')).toHaveText('');
});

test('possess: switching task with the frame open clears the captured path', async ({ page }) => {
  await serveFixtures(page);
  await page.goto('/');

  const panel = page.getByTestId('possess-panel');
  const summary = panel.locator('summary');
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(panel.locator('details')).toHaveAttribute('open', '');

  const frame = page.frameLocator('[data-testid="possess-frame"]');
  await expect(frame.locator('#cart')).toBeVisible();

  const list = page.getByTestId('possess-path');
  await page.keyboard.press('Tab'); // the Leave the demo button
  await page.keyboard.press('Tab'); // into the shop
  await expect(list.locator('li')).toHaveCount(1);

  // Switch the task with the frame open: the fixture changes, so the captured trail must not
  // carry over, and no "stuck in …" status from the old shop may survive. Tab into the promo
  // first so the stale state under test is the strong one: an escaped dialog, not an empty path.
  for (let press = 0; press < 12; press += 1) {
    const onCheckout = await page.evaluate(() => {
      const frameElement = document.querySelector<HTMLIFrameElement>('[data-testid="possess-frame"]');
      return frameElement?.contentDocument?.activeElement?.id === 'checkout';
    });
    if (onCheckout) {
      break;
    }
    await page.keyboard.press('Tab');
  }
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('possess-status')).toHaveText("You're stuck in Join the Coven: no key gets you out.");

  await page.getByRole('combobox', { name: 'Task', exact: true }).selectOption('cursed-checkout-fixed');
  await expect(list.locator('li')).toHaveCount(0);
  await expect(page.getByTestId('possess-status')).toHaveText('');
  await expect(panel).toContainText('The fixed shop closes the popup on Escape');

  // The panel is still open on the new fixture, so the demo continues rather than silently closing.
  await expect(panel.locator('details')).toHaveAttribute('open', '');
  await expect(frame.locator('#cart')).toBeVisible();
});
