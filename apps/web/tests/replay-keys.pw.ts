import { expect, test, type Page } from '@playwright/test';
import {
  currentStepNumber,
  findings,
  gotoApp,
  keyboardActivate,
  liveRegion,
  skipLink,
  stepForward,
  stepItems,
  summonPause,
} from './helpers';

// Feature: web-test-hardening, Requirement 15. The suite runs with reducedMotion: 'reduce', so the
// page loads paused on step 1 and every assertion is about a still page.

async function focusMain(page: Page): Promise<void> {
  await page.keyboard.press('Tab');
  await expect(skipLink(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
}

async function liveText(page: Page): Promise<string> {
  return ((await (await liveRegion(page)).textContent()) ?? '').replace(/\s+/g, ' ').trim();
}

test('replay keys: the arrows step from main and are announced; held modifiers leave them alone', async ({ page }) => {
  await gotoApp(page);
  await focusMain(page);
  const total = await (await stepItems(page)).count();
  expect(total, 'the bundled cursed trace has at least two steps').toBeGreaterThanOrEqual(2);
  expect(await currentStepNumber(page)).toBe(1);

  await page.keyboard.press('ArrowRight');
  await expect.poll(() => currentStepNumber(page)).toBe(2);
  await expect.poll(() => liveText(page)).toMatch(new RegExp(`^Step 2 of ${total}: `));

  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => currentStepNumber(page)).toBe(1);
  await expect.poll(() => liveText(page)).toMatch(new RegExp(`^Step 1 of ${total}: `));

  // A modified arrow belongs to the browser or the screen reader, not to the replay.
  const url = page.url();
  await page.keyboard.press('Control+ArrowRight');
  await page.keyboard.press('Control+ArrowRight');
  // Prove the page processed those keydowns before asserting nothing moved: a plain arrow after
  // them must land on step 2, not step 4.
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => currentStepNumber(page)).toBe(2);
  expect(page.url()).toBe(url);
  await expect(page.getByRole('main')).toBeFocused();
});

test('replay keys: changing the speed with the keyboard never moves the current step', async ({ page }) => {
  await gotoApp(page);
  await focusMain(page);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => currentStepNumber(page)).toBe(2);

  const speed = page.getByRole('combobox', { name: 'Speed' });
  await expect(speed).toHaveValue('1');
  // Type-ahead is the keyboard path Chromium's headless select honours (see selectTaskByKeyboard).
  await speed.focus();
  await speed.pressSequentially('2x');
  await expect(speed).toHaveValue('2');
  expect(await currentStepNumber(page)).toBe(2);
  await expect(page.locator('[aria-current="step"]')).toHaveCount(1);
  await expect(summonPause(page)).toHaveText('Play');
});

test('replay keys: Step forward stops on the last step instead of running past it', async ({ page }) => {
  await gotoApp(page);
  const total = await (await stepItems(page)).count();

  const forward = stepForward(page);
  await forward.focus();
  for (let press = 1; press <= total + 2; press += 1) {
    await page.keyboard.press('Enter');
    await expect.poll(() => currentStepNumber(page)).toBe(Math.min(press + 1, total));
  }
  await expect(page.locator('[aria-current="step"]')).toHaveCount(1);
  await expect.poll(() => liveText(page)).toMatch(new RegExp(`^Step ${total} of ${total}: `));
  await expect(forward).toBeFocused();
});

test('replay keys: a finding jump link pauses the replay, cues its step and announces the finding', async ({
  page,
}) => {
  await gotoApp(page);
  const panel = await findings(page);
  const trap = panel
    .locator('li.finding')
    .filter({ has: page.getByRole('heading', { level: 3, name: /^Keyboard trap/ }) });
  await expect(trap).toHaveCount(1);
  const explanation = ((await trap.locator('h3 + p').textContent()) ?? '').trim();
  expect(explanation.length).toBeGreaterThan(0);

  const jump = trap.getByRole('link', { name: /^Jump to step \d+$/ });
  const step = Number(/(\d+)$/.exec((await jump.textContent()) ?? '')?.[1]);

  // Start the clock first, so the jump has a running replay to pause.
  await keyboardActivate(page, summonPause(page));
  await expect(summonPause(page)).toHaveText('Pause');

  await keyboardActivate(page, jump);
  await expect(summonPause(page)).toHaveText('Play');
  await expect.poll(() => currentStepNumber(page)).toBe(step);
  await expect.poll(() => liveText(page)).toContain(`Step ${step} of `);
  await expect.poll(() => liveText(page)).toContain(explanation);
});
