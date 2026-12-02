import { expect, test } from '@playwright/test';
import { CURSED_FIXED, tabTo } from './helpers';

/**
 * Closing the promo reveals the details step below the fold. The page scrolls that step into view,
 * but it must never leave the restored opener off screen: a focused control the visitor cannot see
 * is the failure mode this guards against, and `toBeFocused()` alone would not catch it.
 */
test('fixed: Escape restores focus to Checkout and keeps it inside the viewport', async ({ page }) => {
  // Deliberately short: the details step and the cart cannot both fit.
  await page.setViewportSize({ width: 480, height: 400 });
  await page.goto(CURSED_FIXED);

  const checkout = page.getByRole('button', { name: 'Checkout' });
  const dialog = page.getByRole('dialog', { name: 'Join the Coven' });

  await tabTo(page, checkout);
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(checkout).toBeFocused();

  const box = await checkout.boundingBox();
  expect(box, 'Checkout has no box').not.toBeNull();
  // Rounded: sub-pixel layout can leave the bottom 0.08 px past the edge.
  const top = Math.round(box?.y ?? -1);
  const bottom = Math.round((box?.y ?? 0) + (box?.height ?? 0));
  expect(top, 'Checkout is above the viewport').toBeGreaterThanOrEqual(0);
  expect(bottom, 'Checkout is below the viewport').toBeLessThanOrEqual(400);
});
