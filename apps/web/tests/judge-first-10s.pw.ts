import { expect, test } from '@playwright/test';
import { gotoApp, keyboardActivate, summonPause } from './helpers';

test('judge first 10s: the verdict strip is derived and the tour is open', async ({ page }) => {
  await gotoApp(page);

  const headline = page.getByTestId('judge-headline');
  await expect(headline).toBeVisible();
  await expect(headline).toContainText('This checkout: axe ✓ 0 violations');
  await expect(headline).toContainText("can't place an order");
  // Derived from the golden cursed trap replay, not typed in by hand.
  await expect(headline).toContainText('stuck after 2 keys');
  await expect(page.getByTestId('judge-headline-fixed')).toHaveCount(0);

  await expect(page.getByTestId('judges-tour')).toHaveAttribute('open', '');
});

test('judge first 10s: reduced motion leaves the replay still', async ({ page }) => {
  await gotoApp(page);

  await expect(page.getByRole('button', { name: 'Summon' })).toBeVisible();
  await expect(page.locator('[aria-current="step"]')).toHaveAttribute('id', 'step-1');
});

test('judge first 10s: without reduced motion the cursed replay plays itself into the trap', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await gotoApp(page);

  // Autoplay starts without a key press...
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  // ...and finishes on the last recorded step, which is inside the trap dialog.
  await expect(page.getByRole('button', { name: 'Summon' })).toBeVisible({ timeout: 15000 });
  const current = page.locator('[aria-current="step"]');
  await expect(current).toHaveAttribute('id', 'step-5');
  await expect(current).toContainText("in dialog 'Join the Coven'");
});

test('judge first 10s: Show fix adds the green completed headline next to the stuck one', async ({ page }) => {
  await gotoApp(page);

  await keyboardActivate(page, page.getByRole('button', { name: 'Show fix' }));

  const headline = page.getByTestId('judge-headline');
  await expect(headline).toContainText('stuck after 2 keys');
  await expect(page.getByTestId('judge-headline-fixed')).toContainText('Task completed in 7 keys');
});

test('judge first 10s: footer links resolve and the stale Show fix hint is gone', async ({ page }) => {
  await gotoApp(page);

  await expect(page.getByRole('link', { name: 'Kiro log' })).toHaveAttribute('href', /docs\/KIRO_LOG\.md$/);
  await expect(page.getByText(/becomes available once that trace is recorded/i)).toHaveCount(0);
});

test('judge first 10s: the possess copy follows the selected task', async ({ page }) => {
  await gotoApp(page);

  await expect(page.getByText(/traps the keyboard on purpose/i)).toBeVisible();

  await page.getByRole('combobox', { name: 'Task', exact: true }).selectOption('cursed-checkout-fixed');
  await expect(page.getByText(/This is the fixed shop/i)).toBeVisible();
  await expect(page.getByText(/traps the keyboard on purpose/i)).toHaveCount(0);
  await expect(page.getByTestId('possess-frame')).toHaveCount(0);

  // The panel only mounts its iframe once opened; the copy above is already task-aware.
  await page.getByRole('combobox', { name: 'Task', exact: true }).selectOption('haunted-settings');
  await expect(page.getByText(/This is a native dialog/i)).toBeVisible();
});

test('judge first 10s: the paused state still answers the keyboard', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await gotoApp(page);

  const toggle = summonPause(page);
  await expect(toggle).toHaveText(/^(Summon|Pause)$/);
  await keyboardActivate(page, toggle);
  await expect(toggle).toHaveText(/^(Summon|Pause)$/);
});
