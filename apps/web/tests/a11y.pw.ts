import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { gotoApp, highContrast, keyboardActivate } from './helpers';

/**
 * Returns one human-readable line per serious/critical violation. Rule IDs and
 * DOM targets are kept so a failure points straight at the offending element.
 */
async function seriousOrCritical(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  return results.violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map(
      (violation) =>
        `${violation.id} [${violation.impact}] ${violation.help} :: ` +
        violation.nodes.map((node) => node.target.join(' ')).join(' | '),
    );
}

test('axe: no serious/critical violations in the default theme', async ({ page }) => {
  await gotoApp(page);

  const violations = await seriousOrCritical(page);
  expect(violations, `Serious/critical axe violations:\n${violations.join('\n')}`).toEqual([]);
});

test('axe: no serious/critical violations in the high-contrast theme', async ({ page }) => {
  await gotoApp(page);

  const toggle = highContrast(page);
  await expect(toggle).toBeVisible();
  await keyboardActivate(page, toggle);

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'high-contrast');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');

  const violations = await seriousOrCritical(page);
  expect(violations, `Serious/critical axe violations (high contrast):\n${violations.join('\n')}`).toEqual(
    [],
  );
});
