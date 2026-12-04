import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { gotoApp, highContrast, keyboardActivate, withBackwardsStep } from './helpers';

/**
 * Returns one human-readable line per serious or critical violation. Rule IDs and
 * DOM targets are kept so a failure points straight at the offending element.
 */
async function seriousOrCritical(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return results.violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map(
      (violation) =>
        `${violation.id} [${violation.impact}] ${violation.help} :: ` +
        violation.nodes.map((node) => node.target.join(' ')).join(' | '),
    );
}

test('axe: the backwards-focus hint and arrow add no serious or critical violations (both themes)', async ({
  page,
}) => {
  await withBackwardsStep(page);
  await gotoApp(page);
  // Guard: axe must actually be looking at the new elements.
  await expect(page.locator('[data-testid="backwards-focus-summary"]')).toBeVisible();
  await expect(page.locator('[data-testid="maze-tile"] title', { hasText: 'Focus jumped backwards' })).not.toHaveCount(
    0,
  );

  const defaultTheme = await seriousOrCritical(page);
  expect(defaultTheme, `Serious or critical axe violations:\n${defaultTheme.join('\n')}`).toEqual([]);

  const toggle = highContrast(page);
  await keyboardActivate(page, toggle);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'high-contrast');

  const contrast = await seriousOrCritical(page);
  expect(contrast, `Serious or critical axe violations (high contrast):\n${contrast.join('\n')}`).toEqual([]);
});

test('axe: no serious or critical violations in the default theme', async ({ page }) => {
  await gotoApp(page);

  const violations = await seriousOrCritical(page);
  expect(violations, `Serious or critical axe violations:\n${violations.join('\n')}`).toEqual([]);
});

test('axe: no serious or critical violations in the high-contrast theme', async ({ page }) => {
  await gotoApp(page);

  const toggle = highContrast(page);
  await expect(toggle).toBeVisible();
  await keyboardActivate(page, toggle);

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'high-contrast');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');

  const violations = await seriousOrCritical(page);
  expect(violations, `Serious or critical axe violations (high contrast):\n${violations.join('\n')}`).toEqual([]);
});
