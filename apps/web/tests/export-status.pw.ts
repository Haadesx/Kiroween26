import { expect, test } from '@playwright/test';
import { seriousViolations } from './feature-helpers';
import { gotoApp } from './helpers';

test('export: keyboard activation downloads the spec and announces it politely', async ({ page }) => {
  await gotoApp(page);

  const button = page.getByRole('button', { name: 'Export test' });
  await expect(button).toBeEnabled();

  const downloadPromise = page.waitForEvent('download');
  await button.focus();
  await page.keyboard.press('Enter');
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('cursed-checkout.spec.ts');

  const status = page.getByTestId('export-status');
  await expect(status).toHaveAttribute('role', 'status');
  // Exact merged wording (#64), including no trailing full stop.
  await expect(status).toHaveText('Download requested: cursed-checkout.spec.ts');

  const violations = await seriousViolations(page);
  expect(violations, `Serious or critical axe violations after export:\n${violations.join('\n')}`).toEqual([]);
});
