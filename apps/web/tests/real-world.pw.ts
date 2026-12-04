import { expect, test } from '@playwright/test';
import { gotoApp } from './helpers';

// A real library's recording is a task like ours: pick it, see TabQuest's verdict, press Show fix
// and the same library with its documented fix replays to a completed task.
for (const library of [
  { option: 'monaco-tab-trapping', title: /Monaco Editor 0\.52\.2/ },
  { option: 'codemirror5-tab-trapping', title: /CodeMirror 5\.65\.21/ },
  { option: 'ace-tab-trapping', title: /Ace editor 1\.32\.7/ },
]) {
  test(`real library: ${library.option} shows its trap, and Show fix replays the fixed run`, async ({ page }) => {
    await gotoApp(page);
    await page.locator('#task-select').selectOption(library.option);
    await expect(page.locator('[data-testid="task-title"]')).toContainText(library.title);
    await expect(page.getByTestId('findings')).toContainText(/Keyboard trap/i);

    await page.getByRole('button', { name: 'Show fix' }).click();
    await expect(page.locator('#task-select')).toHaveValue(`${library.option}-fixed`);
    await expect(page.getByTestId('findings')).not.toContainText(/Keyboard trap/i);
    await expect(page.getByTestId('findings')).toContainText(/Completed/i);
  });
}

test('real library: tingle.js loses focus on close, and Show fix replays a run that keeps it', async ({ page }) => {
  await gotoApp(page);
  await page.locator('#task-select').selectOption('tingle-modal-focus-lost');
  await expect(page.locator('[data-testid="task-title"]')).toContainText(/tingle\.js 0\.16\.0/);
  await expect(page.getByTestId('findings')).toContainText(/Keyboard lost|dropped on the page/i);

  await page.getByRole('button', { name: 'Show fix' }).click();
  await expect(page.locator('#task-select')).toHaveValue('tingle-modal-focus-lost-fixed');
  await expect(page.getByTestId('findings')).not.toContainText(/Keyboard lost|dropped on the page/i);
  await expect(page.getByTestId('findings')).toContainText(/Completed/i);
});

test('story page 7: Replay Ace in TabQuest loads its recording and parks focus on the picker', async ({ page }) => {
  await gotoApp(page);
  await page.getByRole('button', { name: 'Replay Ace in TabQuest' }).click();
  await expect(page.locator('#task-select')).toHaveValue('ace-tab-trapping');
  await expect(page.locator('#task-select')).toBeFocused();
  await expect(page.getByTestId('findings')).toContainText(/Keyboard trap/i);
});

test('the page pane shows the real page as it loads, with the trap boxed on it', async ({ page }) => {
  await gotoApp(page);
  await page.locator('#task-select').selectOption('monaco-tab-trapping');
  const shot = page.getByAltText('Monaco Editor 0.52.2, as the page loads');
  await shot.scrollIntoViewIfNeeded();
  // A real capture at the explorer's 1280px width, not a broken image or the app itself.
  await expect.poll(() => shot.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1280);
  await expect(page.getByTestId('page-problem')).toHaveText(/keyboard trap/i);
  await expect(page.locator('iframe')).toHaveCount(0);
});
