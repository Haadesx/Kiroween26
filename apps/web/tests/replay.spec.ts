import { expect, test } from '@playwright/test';
import {
  currentStep,
  gotoApp,
  keyboardActivate,
  liveRegion,
  skipLink,
  stepBack,
  stepForward,
  stepItems,
  summonPause,
} from './helpers';

test('replay: Step forward ×3 marks step 3 aria-current and the live region announces it', async ({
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

  for (const number of [1, 2, 3]) {
    await keyboardActivate(page, stepForward(page));
    await expect(page.locator('[aria-current="step"]')).toHaveCount(1);
    await expect
      .poll(async () => (await currentStep(page)).innerText())
      .toMatch(new RegExp(`^Step ${number}:`));
  }

  const stepThree = await (await currentStep(page)).innerText();
  expect(stepThree).toContain("focus on 'Remove Ghost Lantern'");

  await expect
    .poll(async () => (await live.innerText()).replace(/\s+/g, ' ').trim())
    .not.toBe(announcementBefore);
  await expect
    .poll(async () => (await live.innerText()).replace(/\s+/g, ' ').trim())
    .toMatch(/step 3|remove ghost lantern/i);

  await keyboardActivate(page, stepBack(page));
  await expect
    .poll(async () => (await currentStep(page)).innerText())
    .toMatch(/^Step 2:/);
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
