import { expect, test } from '@playwright/test';
import { seriousViolations, serveFixtures } from './feature-helpers';
import { gotoApp } from './helpers';

test('possess: the visitor path grows in the iframe and Shift+Tab leaves via the escape control', async ({ page }) => {
  await gotoApp(page);

  const panel = page.getByTestId('possess-panel');
  await expect(panel).toBeVisible();
  await serveFixtures(page);

  const details = panel.locator('details');
  const summary = panel.locator('summary');
  await expect(summary).toHaveText(/try it with your keyboard/i);
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(details).toHaveAttribute('open', '');

  const frame = page.frameLocator('[data-testid="possess-frame"]');
  await expect(frame.locator('#cart')).toBeVisible();

  const list = page.getByTestId('possess-path');
  await expect(list).toHaveAttribute('aria-live', 'polite');
  await expect(list.locator('li')).toHaveCount(0);

  // The escape hatch sits before the iframe: one Tab reaches it, the next enters the shop.
  await page.keyboard.press('Tab');
  const leave = panel.getByRole('button', { name: 'Leave the demo' });
  await expect(leave).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(list.locator('li')).toHaveCount(1);
  await expect(list.locator('li').first()).toContainText(/your step 1: the keyboard on/i);

  await page.keyboard.press('Tab');
  await expect.poll(() => list.locator('li').count()).toBeGreaterThan(1);

  let escaped = false;
  for (let press = 0; press < 30; press += 1) {
    if (await leave.evaluate((element) => element === document.activeElement)) {
      escaped = true;
      break;
    }
    await page.keyboard.press('Shift+Tab');
  }
  expect(escaped, 'Shift+Tab leaves the iframe and reaches the Leave the demo control').toBe(true);
  await expect(leave).toBeFocused();

  const violations = await seriousViolations(page);
  expect(
    violations,
    `Serious or critical axe violations with the possess panel open:\n${violations.join('\n')}`,
  ).toEqual([]);

  await page.keyboard.press('Enter');
  await expect(details).not.toHaveAttribute('open', '');
  await expect(summary).toBeFocused();
  await expect(list.locator('li')).toHaveCount(0);
});

test('possess: two Escapes leave the demo from inside the open promo trap', async ({ page }) => {
  await gotoApp(page);

  const panel = page.getByTestId('possess-panel');
  await expect(panel).toBeVisible();
  await serveFixtures(page);

  const details = panel.locator('details');
  const summary = panel.locator('summary');
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(details).toHaveAttribute('open', '');

  const frame = page.frameLocator('[data-testid="possess-frame"]');
  await expect(frame.locator('#cart')).toBeVisible();
  await page.keyboard.press('Tab'); // Leave the demo
  await page.keyboard.press('Tab'); // into the shop

  // Walk to Checkout inside the fixture with real Tab presses, then open the promo.
  for (let press = 0; press < 15; press += 1) {
    const onCheckout = await page.evaluate(() => {
      const element = document.querySelector<HTMLIFrameElement>('[data-testid="possess-frame"]');
      return element?.contentDocument?.activeElement?.id === 'checkout';
    });
    if (onCheckout) break;
    await page.keyboard.press('Tab');
  }
  await page.keyboard.press('Enter');
  await expect(frame.locator('#promo-dialog')).toBeVisible();

  // Two presses cycle Email -> Join -> Email inside the dialog: the trap is real.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('possess-status')).toContainText("You're stuck in Join the Coven");

  // First Escape is swallowed by the fixture (that is the bug on show); the panel arms.
  await page.keyboard.press('Escape');
  await expect(frame.locator('#promo-dialog')).toBeVisible();
  await expect(page.getByTestId('possess-armed')).toContainText(/Press Escape once more/i);

  // Second Escape must leave the demo even though focus is inside the trap.
  await page.keyboard.press('Escape');
  await expect(details).not.toHaveAttribute('open', '');
  await expect(summary).toBeFocused();
  await expect(page.getByTestId('possess-frame')).toHaveCount(0);
  await expect(page.getByTestId('possess-path').locator('li')).toHaveCount(0);
});
