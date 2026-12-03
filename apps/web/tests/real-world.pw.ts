import { expect, test } from '@playwright/test';
import { gotoApp } from './helpers';

// A real library's recording is a task like ours: pick it, see TabQuest's verdict, press Show fix
// and the same library with its documented fix replays to a completed task.
for (const library of [
  { option: 'monaco-tab-trapping', title: /Monaco Editor 0\.52\.2/ },
  { option: 'codemirror5-tab-trapping', title: /CodeMirror 5\.65\.21/ },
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
