import { expect, test } from '@playwright/test';
import {
  gotoApp,
  selectTaskByKeyboard,
  skipLink,
  tabStop,
} from './helpers';

test('task picker switches to Haunted Settings and Cursed Checkout (fixed) by keyboard', async ({
  page,
}) => {
  await gotoApp(page);

  // The picker must be reachable with Tab before we switch it with arrow keys.
  await page.keyboard.press('Tab');
  await expect(skipLink(page)).toBeFocused();
  await page.keyboard.press('Enter');

  let reached = false;
  for (let i = 0; i < 40; i += 1) {
    const stop = await tabStop(page);
    if (/^task$/i.test(stop.name) || stop.testId === 'task-picker') {
      reached = true;
      break;
    }
  }
  expect(reached, 'the task picker is reachable with Tab from main').toBe(true);

  await selectTaskByKeyboard(page, 'Haunted Settings');
  await expect(page.locator('[data-testid="task-title"]')).toContainText(/haunted settings/i);

  await selectTaskByKeyboard(page, 'Cursed Checkout (fixed)');
  await expect(page.locator('[data-testid="task-title"]')).toContainText(/fixed/i);

  await selectTaskByKeyboard(page, 'Cursed Checkout');
  await expect(page.locator('[data-testid="task-title"]')).toContainText(/cursed checkout/i);
});
