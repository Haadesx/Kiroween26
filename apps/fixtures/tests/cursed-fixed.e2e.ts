import { expect, test } from '@playwright/test';
import { CURSED_FIXED, tabTo } from './helpers';

test('fixed: checkout completes with the keyboard alone', async ({ page }) => {
  await page.goto(CURSED_FIXED);

  const checkout = page.getByRole('button', { name: 'Checkout' });
  const dialog = page.getByRole('dialog', { name: 'Join the Coven' });

  // Only Tab/Shift+Tab/Enter/Space/Escape below — no pointer input anywhere in this test.
  await tabTo(page, checkout);
  await page.keyboard.press('Enter');

  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('textbox', { name: /email/i })).toBeFocused();
  await expect(dialog.getByRole('button', { name: /close/i })).toBeVisible();

  // Escape is the documented escape hatch here, and the opener gets focus back.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(checkout).toBeFocused();

  const placeOrder = page.getByRole('button', { name: 'Place order' });
  await tabTo(page, placeOrder);
  await page.keyboard.press('Space');

  await expect(page).toHaveURL(/\/cursed-checkout\/confirmation\/(\?fixed=1)?$/);
  await expect(page.getByRole('heading', { name: 'Order placed' })).toBeVisible();
});
