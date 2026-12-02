import { expect, test } from '@playwright/test';
import { seriousViolations } from './feature-helpers';
import { gotoApp } from './helpers';

test('show fix: announces the switch, parks focus on the picker, and can go back', async ({ page }) => {
  await gotoApp(page);

  const fix = page.getByRole('button', { name: 'Show fix' });
  await expect(fix).toBeEnabled();

  const live = page.getByTestId('live-region');
  const before = (await live.innerText()).trim();

  await fix.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('task-title')).toContainText(/fixed/i);
  // Merged feature (wp6 #64): a missing announcement is a regression, not a skip.
  await expect
    .poll(async () => (await live.innerText()).trim())
    .toContain('Showing the fixed trace');
  expect((await live.innerText()).trim()).not.toBe(before);

  // The focused control disables/removes itself; focus must land on the picker, never body.
  const picker = page.getByRole('combobox', { name: 'Task', exact: true });
  await expect(picker).toBeFocused();

  const violations = await seriousViolations(page);
  expect(violations, `Serious/critical axe violations after Show fix:\n${violations.join('\n')}`).toEqual(
    [],
  );

  const back = page.getByTestId('back-to-recorded-task');
  await expect(back).toBeVisible();
  await back.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('task-title')).toContainText(/Cursed Checkout$/);
  await expect.poll(async () => (await live.innerText()).trim()).toContain('Showing Cursed Checkout');
  await expect(picker).toBeFocused();
});
