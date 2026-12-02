import { expect, test } from '@playwright/test';
import { seriousViolations, serveFixtures, skipUnlessPresent } from './feature-helpers';
import { gotoApp } from './helpers';

test('possess: the visitor path grows in the iframe and Shift+Tab leaves via the escape control', async ({
  page,
}) => {
  await gotoApp(page);

  const panel = page.getByTestId('possess-panel');
  await skipUnlessPresent(panel, 'Possess the wisp is not on this base (wp/wp-possess, #61)');

  await serveFixtures(page);

  const details = panel.locator('details');
  const summary = panel.locator('summary');
  await expect(summary).toHaveText(/possess the wisp/i);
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
  const leave = panel.getByRole('button', { name: 'Leave the fixture' });
  await expect(leave).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(list.locator('li')).toHaveCount(1);
  await expect(list.locator('li').first()).toContainText(/your step 1: focus on/i);

  // Walking inside the fixture grows the visitor's own path.
  await page.keyboard.press('Tab');
  await expect.poll(() => list.locator('li').count()).toBeGreaterThan(1);

  // Shift+Tab must leave the iframe and reach the escape control; focus is never stuck.
  let escaped = false;
  for (let press = 0; press < 30; press += 1) {
    if (await leave.evaluate((element) => element === document.activeElement)) {
      escaped = true;
      break;
    }
    await page.keyboard.press('Shift+Tab');
  }
  expect(escaped, 'Shift+Tab leaves the iframe and reaches the Leave the fixture control').toBe(true);
  await expect(leave).toBeFocused();

  const violations = await seriousViolations(page);
  expect(
    violations,
    `Serious/critical axe violations with the possess panel open:\n${violations.join('\n')}`,
  ).toEqual([]);

  // The escape control closes the panel, returns focus to the summary, and clears the path.
  await page.keyboard.press('Enter');
  await expect(details).not.toHaveAttribute('open', '');
  await expect(summary).toBeFocused();
  await expect(list.locator('li')).toHaveCount(0);
});
