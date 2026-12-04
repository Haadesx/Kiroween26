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
  // The case story and the page pane now sit above the maze, so "first screen" means the maze's
  // own: bring the map pane to the top of the window; the target must be in view where the pane
  // opens (on the wisp's start), with no one scrolling the pane.
  const viewport = page.getByTestId('maze-viewport');
  await viewport.evaluate((element) => element.scrollIntoView({ block: 'start' }));
  const target = await box(locator);
  const pane = await box(viewport);
  const window = page.viewportSize();
  if (window === null) throw new Error('no viewport size');
  expect(target.y).toBeGreaterThanOrEqual(pane.y);
  expect(target.y + target.height).toBeLessThanOrEqual(Math.min(pane.y + pane.height, window.height));
}

test('judge review (a): the Goal unreachable tombstone is on the first screen', async ({ page }) => {
  await gotoApp(page);
  const tombstone = page.getByTestId('maze-svg').locator('[data-testid="finding-marker"][data-kind="blocked"]');
  await expect(tombstone).toHaveCount(1);
  await expect(tombstone).toContainText('Goal not reached');
  await onFirstScreen(page, tombstone);
});

test('judge review (b, e): Haunted Settings rooms count their real focus stops', async ({ page }) => {
  await gotoApp(page);
  await selectTaskByKeyboard(page, 'Haunted Settings');
  const maze = page.getByTestId('maze-svg');

  const dialog = maze.locator('[data-testid="maze-room"][data-label="Choose your familiar"]');
  await expect(dialog).toContainText('Popup · 3 stops');
  await expect(dialog.locator('[data-testid="maze-tile"]')).toHaveCount(3);

  const pageRoom = maze.locator('[data-testid="maze-room"][data-label="Page"]');
  await expect(pageRoom).toContainText('Page · 7 stops');
});

test('judge review (c): the fixed line names the fix and the key presses, with no stamp symbol', async ({ page }) => {
  await gotoApp(page);
  await keyboardActivate(page, page.getByRole('button', { name: 'Show fix' }));
  const fixed = page.getByTestId('judge-headline-fixed');
  await expect(fixed).toBeVisible();
  expect((await fixed.innerText()).trim()).toBe('With the fix, the same task finishes in 7 key presses.');
  expect(await fixed.innerText()).not.toMatch(/[✓✗]/);
});

test('judge review (d): findings and maze name the same number of controls with no focus indicator', async ({
  page,
}) => {
  await gotoApp(page);
  await expect(page.getByTestId('invisible-focus-summary')).toHaveText(
    /^1 control shows no outline when the keyboard is on it/,
  );
  await expect(page.locator('#maze-title')).toContainText('1 control with no outline');
});

test('judge review (f): the Goal not reached link lands on the last step that made progress', async ({ page }) => {
  await gotoApp(page);
  const blocked = page.getByTestId('findings').locator('li.finding--blocked');
  const jump = blocked.getByRole('link', { name: 'Jump to step 3' });
  await expect(jump).toHaveAttribute('href', '#step-3');
  await keyboardActivate(page, jump);
  await expect(page.locator('[aria-current="step"]')).toHaveAttribute('id', 'step-3');
});
