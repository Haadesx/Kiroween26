import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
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
  await expect
    .poll(async () => (await live.innerText()).trim())
    .toContain('Showing the fixed trace');
  expect((await live.innerText()).trim()).not.toBe(before);

  // The focused control disables/removes itself; focus must land on the picker, never body.
  await expect(picker).toBeFocused();

  const violations = await seriousViolations(page);
  expect(violations, `Serious/critical axe violations after Show fix:\n${violations.join('\n')}`).toEqual(
    [],
  );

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
  const missing = TASKS.find((task) => !recordedTaskIds().has(task.id));
  if (missing === undefined) {
    test.skip(
      true,
      'RELEASE GATE: every task has a bundled recording (all three golden traces are present), so Back to recorded task never renders; re-enable when a task loses its recording',
    );
    return;
  }

  await gotoApp(page);
  const picker = page.getByRole('combobox', { name: 'Task', exact: true });
  await picker.focus();
  await picker.pressSequentially(missing.label);
  await picker.press('Enter');
  await expect(page.getByTestId('task-title')).toHaveText(missing.label);

  const back = page.getByTestId('back-to-recorded-task');
  await expect(back).toBeVisible();
  await back.focus();
  await page.keyboard.press('Enter');
  await expect(picker).toBeFocused();
  await expect(page.getByTestId('task-title')).not.toHaveText(missing.label);
});
