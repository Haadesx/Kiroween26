import { expect, test } from '@playwright/test';
import { seriousViolations } from './feature-helpers';
import { gotoApp } from './helpers';

test('ghosts: invisible-focus steps are named in text and summarised in findings', async ({ page }) => {
  await gotoApp(page);

  const ghostSteps = page
    .locator('[data-testid="trace-steps"] li')
    .filter({ hasText: /no visible focus indicator/i });

  // Explicit release-state gate, not a feature skip: #64 ships the renderer, but no bundled
  // trace has an invisible-focus node yet, so there is nothing for this test to assert.
  // It turns on automatically when a golden/demo trace with a ghost is recorded (G-23);
  // until then #64's unit tests are the renderer coverage.
  if ((await ghostSteps.count()) === 0) {
    test.skip(
      true,
      'RELEASE GATE: no bundled trace contains an invisible-focus node yet (G-23 golden/demo trace); renderer covered by #64 unit tests',
    );
  }

  const first = ghostSteps.first();
  await expect(first.locator('[data-testid="ghost-icon"]')).toHaveAttribute('aria-hidden', 'true');

  const summary = page.getByTestId('invisible-focus-summary');
  await expect(summary).toContainText(/no visible focus indicator/i);
  await expect(summary).toContainText(/WCAG 2\.4\.7/);

  const jump = summary.getByRole('link', { name: /jump to first/i });
  await expect(jump).toBeVisible();
  await jump.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[aria-current="step"]')).toContainText(/no visible focus indicator/i);

  const violations = await seriousViolations(page);
  expect(
    violations,
    `Serious/critical axe violations with ghost steps:\n${violations.join('\n')}`,
  ).toEqual([]);
});
