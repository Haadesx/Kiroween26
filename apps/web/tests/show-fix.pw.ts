import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { seriousViolations } from './feature-helpers';
import { gotoApp } from './helpers';

/** `apps/web/tests/` -> repo root. */
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

const TASKS = [
  { id: 'cursed-checkout', label: 'Cursed Checkout' },
  { id: 'cursed-checkout-fixed', label: 'Cursed Checkout (fixed)' },
  { id: 'haunted-settings', label: 'Haunted Settings' },
] as const;

/** Task ids with a bundled recording (golden wins over sample in loadTraces). */
function recordedTaskIds(): Set<string> {
  const ids = new Set<string>();
  for (const kind of ['golden', 'sample']) {
    const dir = resolve(ROOT, 'traces', kind);
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir)) {
      if (!file.endsWith('.trace.json')) continue;
      try {
        const trace = JSON.parse(readFileSync(resolve(dir, file), 'utf8')) as {
          task?: { id?: string };
        };
        if (trace.task?.id !== undefined) ids.add(trace.task.id);
      } catch {
        // A malformed trace is a data problem for check:schema, not this test.
      }
    }
  }
  return ids;
}

/**
 * Serve the app bundle with one task's recording renamed away, so the loader finds no trace for
 * it and the shell renders its "No recording for this task yet." state. The real bundle always records every
 * task (asserted in the test), so this is the only way to reach that state end to end. Mirrors
 * `withBackwardsStep` in helpers.ts; call before `gotoApp`.
 */
async function withoutRecording(page: Page, taskId: string): Promise<void> {
  const html = await (await page.request.get('/')).text();
  const src = /<script[^>]+src="([^"]+\.js)"/.exec(html)?.[1];
  if (src === undefined) throw new Error('withoutRecording: no <script src=...js> in the served index.html.');
  const scriptPath = new URL(src, 'http://localhost/').pathname;
  const original = await (await page.request.get(scriptPath)).text();

  const marker = `task:{id:\`${taskId}\``;
  const found = original.split(marker).length - 1;
  if (found !== 1) {
    throw new Error(
      `withoutRecording: expected exactly one bundled trace for '${taskId}' (marker ${marker}), found ${found}. ` +
        'The bundled traces or their minified shape changed; update withoutRecording in apps/web/tests/show-fix.pw.ts.',
    );
  }
  const patched = original.replace(marker, `task:{id:\`${taskId}-hidden-by-test\``);
  await page.route(`**${scriptPath}`, (route) =>
    route.fulfill({ status: 200, contentType: 'text/javascript', body: patched }),
  );
}

test('show fix: announces the switch, parks focus on the picker, and the picker returns to the cursed trace', async ({
  page,
}) => {
  await gotoApp(page);

  const fix = page.getByRole('button', { name: 'Show fix' });
  await expect(fix).toBeEnabled();

  const live = page.getByTestId('live-region');
  const before = (await live.innerText()).trim();

  await fix.focus();
  await page.keyboard.press('Enter');
  const picker = page.getByRole('combobox', { name: 'Task', exact: true });
  await expect(page.getByTestId('task-title')).toHaveText('Cursed Checkout (fixed)');
  await expect(picker).toHaveValue('cursed-checkout-fixed');
  await expect.poll(async () => (await live.innerText()).trim()).toContain('Showing the fixed version');
  expect((await live.innerText()).trim()).not.toBe(before);

  // The focused control disables/removes itself; focus must land on the picker, never body.
  await expect(picker).toBeFocused();

  const violations = await seriousViolations(page);
  expect(violations, `Serious or critical axe violations after Show fix:\n${violations.join('\n')}`).toEqual([]);

  // Go back with the keyboard. Native selects on headless Chromium do not honour ArrowUp/Down
  // on a closed list, so use type-to-select (the cross-platform keyboard path) and Enter.
  await picker.pressSequentially('Cursed Checkout');
  await picker.press('Enter');
  await expect(page.getByTestId('task-title')).toHaveText('Cursed Checkout');
  await expect(picker).toHaveValue('cursed-checkout');
  // The cursed recording is shown: its trap finding is not present in the fixed trace.
  await expect(page.getByTestId('findings')).toContainText(/Keyboard trap/i);
  await expect(picker).toBeFocused();
});

test('show fix: the back control is keyboard-operable when a task has no recording', async ({ page }) => {
  // Guarantee: the release bundle records every task (all three golden traces), so "Back to
  // recorded task" never renders on the real data. Assert that guarantee, then reach the
  // unrecorded state on purpose by hiding one recording from the served bundle.
  const recorded = recordedTaskIds();
  expect(
    TASKS.filter((task) => !recorded.has(task.id)).map((task) => task.id),
    'every task in the picker must have a bundled golden or sample trace',
  ).toEqual([]);

  // Haunted Settings has a golden trace and no sample, so hiding it leaves the task unrecorded;
  // the back control then returns to the first recorded task, Cursed Checkout.
  const missing = TASKS[2];
  await withoutRecording(page, missing.id);

  await gotoApp(page);
  const picker = page.getByRole('combobox', { name: 'Task', exact: true });
  await picker.focus();
  await picker.pressSequentially(missing.label);
  await picker.press('Enter');
  await expect(page.getByTestId('task-title')).toHaveText(missing.label);
  await expect(page.getByText('No recording for this task yet.')).toBeVisible();

  const back = page.getByTestId('back-to-recorded-task');
  await expect(back).toBeVisible();
  await back.focus();
  await page.keyboard.press('Enter');
  await expect(picker).toBeFocused();
  await expect(page.getByTestId('task-title')).toHaveText('Cursed Checkout');
  await expect(picker).toHaveValue('cursed-checkout');
});
