import { expect, test } from '@playwright/test';
import { seriousViolations, skipUnlessPresent } from './feature-helpers';
import { gotoApp } from './helpers';

test('judges tour: native details opens by keyboard and its steps are reachable', async ({ page }) => {
  await gotoApp(page);

  const tour = page.getByTestId('judges-tour');
  await skipUnlessPresent(tour, 'The judges tour is not on this base (shell feature)');

  const summary = tour.locator('summary');
  await expect(summary).toHaveText(/For judges: 60-second tour/i);

  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(tour).toHaveAttribute('open', '');
  await expect(tour.getByRole('listitem').first()).toBeVisible();

  await page.keyboard.press('Tab');
  await expect(tour.getByRole('link').first()).toBeFocused();

  // A native <summary> toggles with Space as well as Enter.
  await summary.focus();
  await page.keyboard.press(' ');
  await expect(tour).not.toHaveAttribute('open', '');

  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(tour).toHaveAttribute('open', '');

  const violations = await seriousViolations(page);
  expect(
    violations,
    `Serious/critical axe violations with the tour open:\n${violations.join('\n')}`,
  ).toEqual([]);
});
