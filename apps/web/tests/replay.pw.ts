import { expect, test } from '@playwright/test';
import {
  currentStep,
  currentStepNumber,
  gotoApp,
  keyboardActivate,
  liveRegion,
  skipLink,
  stepBack,
  stepForward,
  stepItems,
  summonPause,
} from './helpers';

test('replay: three Step forwards advance aria-current three steps and the live region announces it', async ({
  page,
}) => {
  await gotoApp(page);

  const live = await liveRegion(page);
  const liveAttribute = await live.getAttribute('aria-live');
  const liveRole = await live.getAttribute('role');
  expect(
    liveAttribute === 'polite' || liveRole === 'status',
    'the replay announcement region must be polite (aria-live="polite" or role="status")',
  ).toBe(true);

  const items = await stepItems(page);
  await expect(items.first()).toBeVisible();
  const firstStep = (await items.first().innerText()).replace(/\s+/g, ' ').trim();
  expect(firstStep).toMatch(/^Step 1: (Tab|Shift\+Tab|Enter|Space|Escape) → focus on '.+'/);

  const announcementBefore = (await live.innerText()).replace(/\s+/g, ' ').trim();

  // The shell marks step 1 current on load, so "three presses forward" means
  // +3 from there, not literally step 3. Keep the model explicit.
  const start = await currentStepNumber(page);
  expect(start, 'the shell marks the first step current on load').toBe(1);
  const total = await items.count();
  expect(start + 3, 'the trace has at least three steps after the current one').toBeLessThanOrEqual(
    total,
  );

  for (const offset of [1, 2, 3]) {
    await keyboardActivate(page, stepForward(page));
    await expect(page.locator('[aria-current="step"]')).toHaveCount(1);
    await expect.poll(() => currentStepNumber(page)).toBe(start + offset);
  }

  const target = start + 3;
  const currentText = await (await currentStep(page)).innerText();
  expect(currentText).toMatch(new RegExp(`^Step ${target}:`));
  expect(currentText).toContain("focus on '");

  await expect
    .poll(async () => (await live.innerText()).replace(/\s+/g, ' ').trim())
    .not.toBe(announcementBefore);
  await expect
    .poll(async () => (await live.innerText()).replace(/\s+/g, ' ').trim())
    .toMatch(new RegExp(`step ${target}\\b`, 'i'));

  await keyboardActivate(page, stepBack(page));
  await expect.poll(() => currentStepNumber(page)).toBe(target - 1);
  await expect(page.locator('[aria-current="step"]')).toHaveCount(1);
});

test('replay: Space toggles Summon/Pause when focus is on main', async ({ page }) => {
  await gotoApp(page);

  // Keyboard path to main: Tab to the skip link, Enter moves focus into main.
  await page.keyboard.press('Tab');
  await expect(skipLink(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect
    .poll(() =>
      page.evaluate(() => {
        const active = document.activeElement;
        return active instanceof HTMLElement && active.closest('main') !== null;
      }),
    )
    .toBe(true);

  const toggle = summonPause(page);
  await expect(toggle).toHaveText(/summon/i);

  await page.keyboard.press('Space');
  await expect(toggle).toHaveText(/pause/i);

  await page.keyboard.press('Space');
  await expect(toggle).toHaveText(/summon/i);
});
