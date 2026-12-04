import { expect, test, type Page } from '@playwright/test';
import { seriousViolations } from './feature-helpers';
import { gotoApp, highContrast, keyboardActivate, selectTaskByKeyboard } from './helpers';

// Feature: web-test-hardening, Requirement 16

async function expectAxeClean(page: Page, label: string): Promise<void> {
  const violations = await seriousViolations(page);
  expect(violations, `Serious or critical axe violations (${label}):\n${violations.join('\n')}`).toEqual([]);
}

async function switchTheme(page: Page): Promise<void> {
  await keyboardActivate(page, highContrast(page));
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'high-contrast');
}

test('haunted settings: the native dialog is a warded loop, never a trap', async ({ page }) => {
  await gotoApp(page);
  await selectTaskByKeyboard(page, 'Haunted Settings');
  await expect(page.getByTestId('task-title')).toHaveText('Haunted Settings');

  const maze = page.getByTestId('maze-svg');
  const loop = maze.locator('[data-testid="finding-marker"][data-kind="intentional-loop"]');
  await expect(loop).not.toHaveCount(0);
  // The marker carries words, not just a purple ring.
  await expect(loop.first()).toHaveAttribute('data-label', /Loop with a way out/);
  await expect(loop.first().locator('title').first()).toHaveText(/not a trap/);
  await expect(maze.locator('[data-testid="finding-marker"][data-kind="trap"]')).toHaveCount(0);

  const panel = page.getByTestId('findings');
  await expect(panel.getByRole('heading', { level: 3, name: /^Loop with a way out/ })).toHaveCount(1);
  await expect(panel.getByRole('heading', { level: 3, name: /Keyboard trap/ })).toHaveCount(0);
  await expect(panel).toContainText('keeps the keyboard inside on purpose, and Escape takes the keyboard out of it');
});

for (const task of [
  { id: 'haunted-settings', label: 'Haunted Settings' },
  { id: 'cursed-checkout-fixed', label: 'Cursed Checkout (fixed)' },
] as const) {
  test(`axe: ${task.label} has no serious or critical violations in either theme`, async ({ page }) => {
    await gotoApp(page);
    await page.getByRole('combobox', { name: 'Task', exact: true }).selectOption(task.id);
    await expect(page.getByTestId('task-title')).toHaveText(task.label);
    await expect(page.getByTestId('maze-svg')).toBeVisible();

    await expectAxeClean(page, `${task.label}, default theme`);
    await switchTheme(page);
    await expectAxeClean(page, `${task.label}, high contrast`);
  });
}

test.describe('on a 360x640 phone', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test('axe: the default task has no serious or critical violations in either theme', async ({ page }) => {
    await gotoApp(page);
    await expect(page.getByTestId('maze-svg')).toBeVisible();

    await expectAxeClean(page, 'mobile, default theme');
    await switchTheme(page);
    await expectAxeClean(page, 'mobile, high contrast');
  });
});
