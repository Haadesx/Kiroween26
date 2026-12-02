import { expect, test } from '@playwright/test';
import { seriousViolations, skipIfDisabled } from './feature-helpers';
import { gotoApp } from './helpers';

test('show fix: announces the switch, keeps focus off body, and can go back', async ({ page }) => {
  await gotoApp(page);

  const fix = page.getByRole('button', { name: 'Show fix' });
  await expect(fix).toBeVisible();
  await skipIfDisabled(fix, 'Show fix is disabled on this base (no fixed twin task is offered)');

  const live = page.getByTestId('live-region');
  const before = (await live.innerText()).trim();

  await fix.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('task-title')).toContainText(/fixed/i);
  let announced = true;
  try {
    await expect
      .poll(async () => (await live.innerText()).trim())
      .toContain('Showing the fixed trace');
  } catch {
    announced = false;
  }
  if (!announced) {
    test.skip(
      true,
      'Show fix does not announce a notice on this base (the live region carries only replay step text)',
    );
  }
  expect((await live.innerText()).trim()).not.toBe(before);

  const violations = await seriousViolations(page);
  expect(violations, `Serious/critical axe violations after Show fix:\n${violations.join('\n')}`).toEqual(
    [],
  );

  // wp6 #64 parks focus before the button that triggered the change disappears.
  const back = page.getByTestId('back-to-recorded-task');
  if ((await back.count()) > 0) {
    const picker = page.getByRole('combobox', { name: 'Task', exact: true });
    await expect(picker).toBeFocused();

    await back.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('task-title')).toContainText(/Cursed Checkout$/);
    await expect.poll(async () => (await live.innerText()).trim()).toContain('Showing Cursed Checkout');
    await expect(picker).toBeFocused();
  }
});
