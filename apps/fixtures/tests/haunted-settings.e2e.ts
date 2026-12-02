import { expect, test } from '@playwright/test';
import { SETTINGS, focusIsInside, focusLeftDialog, tabTo } from './helpers';

test('haunted settings: the dialog loop is escapable and Save is announced', async ({ page }) => {
  await page.goto(SETTINGS);

  const opener = page.getByRole('button', { name: /change familiar/i });
  const dialog = page.locator('dialog[open]');

  await tabTo(page, opener);
  await page.keyboard.press('Enter');

  await expect(dialog).toBeVisible();
  expect(await focusIsInside(dialog)).toBe(true);

  // A focus loop is fine here: it is native dialog containment, and Escape is a real way out.
  for (let i = 0; i < 10; i += 1) {
    await page.keyboard.press('Tab');
    expect(await focusLeftDialog(dialog), `Tab ${i + 1} reached a control outside the dialog`).toBe(false);
  }

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();

  await tabTo(page, page.getByRole('button', { name: /save settings/i }));
  await page.keyboard.press('Enter');

  await expect(page.getByRole('status')).toContainText('Settings saved');
});
