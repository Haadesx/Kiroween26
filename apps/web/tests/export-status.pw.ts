import { expect, test } from '@playwright/test';
import { seriousViolations, skipIfDisabled } from './feature-helpers';
import { gotoApp } from './helpers';

test('export: keyboard activation downloads the spec and announces it politely', async ({ page }) => {
  await gotoApp(page);

  const button = page.getByRole('button', { name: 'Export test' });
  await expect(button).toBeVisible();
  await skipIfDisabled(
    button,
    'Export test is disabled on this base (the task needs a trace and a generated spec; lands with wp6 #64)',
  );

  const downloadPromise = page.waitForEvent('download');
  await button.focus();
  await page.keyboard.press('Enter');
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('cursed-checkout.spec.ts');

  const status = page.getByTestId('export-status');
  await expect(status).toHaveAttribute('role', 'status');
  await expect(status).toContainText('cursed-checkout.spec.ts');

  const violations = await seriousViolations(page);
  expect(violations, `Serious/critical axe violations after export:\n${violations.join('\n')}`).toEqual([]);
});
