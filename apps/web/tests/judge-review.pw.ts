import { expect, test, type Locator, type Page } from '@playwright/test';
import { gotoApp, keyboardActivate, selectTaskByKeyboard } from './helpers';

// G-74: the final judge review, checked in the window the judges used (1280x720, the default
// reduced-motion still page from playwright.config.ts, so no autoplay moves the map under us).
test.use({ viewport: { width: 1280, height: 720 } });

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (found === null) throw new Error('element has no box');
  return found;
}

async function onFirstScreen(page: Page, locator: Locator): Promise<void> {
  const target = await box(locator);
  const pane = await box(page.getByTestId('maze-viewport'));
  const window = page.viewportSize();
  if (window === null) throw new Error('no viewport size');
  // Inside the map pane's scroll window, and above the fold, with the page itself unscrolled.
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(target.y).toBeGreaterThanOrEqual(pane.y);
  expect(target.y + target.height).toBeLessThanOrEqual(Math.min(pane.y + pane.height, window.height));
}

test('judge review (a): the Goal unreachable tombstone is on the first screen', async ({ page }) => {
  await gotoApp(page);
  const tombstone = page.getByTestId('maze-svg').locator('[data-testid="finding-marker"][data-kind="blocked"]');
  await expect(tombstone).toHaveCount(1);
  await expect(tombstone).toContainText('Goal unreachable');
  await onFirstScreen(page, tombstone);
});

test('judge review (b, e): Haunted Settings rooms count their real focus stops', async ({ page }) => {
  await gotoApp(page);
  await selectTaskByKeyboard(page, 'Haunted Settings');
  const maze = page.getByTestId('maze-svg');

  const dialog = maze.locator('[data-testid="maze-room"][data-label="Choose your familiar"]');
  await expect(dialog).toContainText('Dialog · 3 focus stops');
  await expect(dialog.locator('[data-testid="maze-tile"]')).toHaveCount(3);

  const pageRoom = maze.locator('[data-testid="maze-room"][data-label="Page"]');
  await expect(pageRoom).toContainText('Page · 7 focus stops');
});

test('judge review (c): the Fixed stamp starts with its check mark, not a separator dot', async ({ page }) => {
  await gotoApp(page);
  await keyboardActivate(page, page.getByRole('button', { name: 'Show fix' }));
  const fixed = page.getByTestId('judge-headline-fixed');
  await expect(fixed).toBeVisible();
  expect((await fixed.innerText()).trim()).toBe('✓ Fixed: Task completed in 7 keys');
});

test('judge review (d): findings and maze name the same number of controls with no focus indicator', async ({
  page,
}) => {
  await gotoApp(page);
  await expect(page.getByTestId('invisible-focus-summary')).toHaveText(/^1 control shows no visible focus indicator/);
  await expect(page.locator('#maze-title')).toContainText('1 control with no visible focus indicator');
});

test('judge review (f): the Blocked goal link lands on the last step that made progress', async ({ page }) => {
  await gotoApp(page);
  const blocked = page.getByTestId('findings').locator('li.finding--blocked');
  const jump = blocked.getByRole('link', { name: 'Jump to step 3' });
  await expect(jump).toHaveAttribute('href', '#step-3');
  await keyboardActivate(page, jump);
  await expect(page.locator('[aria-current="step"]')).toHaveAttribute('id', 'step-3');
});
