import { expect, test } from '@playwright/test';
import {
  collectTabOrder,
  currentStepNumber,
  findings,
  gotoApp,
  highContrast,
  keyboardActivate,
  liveRegion,
  selectedLabel,
  showFix,
  stepBack,
  stepForward,
  summonPause,
  tabStop,
  tryItYourself,
  withBackwardsStep,
  type FocusStop,
} from './helpers';

function findStop(stops: FocusStop[], predicate: (stop: FocusStop) => boolean): number {
  return stops.findIndex(predicate);
}

test('keyboard: skip link comes first, moves focus into main, and controls follow a logical order', async ({
  page,
}) => {
  await gotoApp(page);

  const first = await tabStop(page);
  expect(first.tag, 'the first Tab stop must be the skip link').toBe('a');
  expect(first.name).toMatch(/skip/i);

  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => Boolean(document.activeElement?.closest('main')))).toBe(true);

  const stops = await collectTabOrder(page, 80);
  await test.info().attach('tab-order.json', {
    body: JSON.stringify(stops, null, 2),
    contentType: 'application/json',
  });

  expect(stops.length, 'the page should expose more than a handful of Tab stops').toBeGreaterThan(10);

  const taskPicker = findStop(stops, (s) => /^task$/i.test(s.name) || s.testId === 'task-picker');
  const summon = findStop(stops, (s) => /^(play|pause)\b/i.test(s.name));
  const back = findStop(stops, (s) => /^step back\b/i.test(s.name));
  const forward = findStop(stops, (s) => /^step forward\b/i.test(s.name));
  const speed = findStop(stops, (s) => /^speed$/i.test(s.name) || /0\.5|1×|2×/.test(s.name));
  const fix = findStop(stops, (s) => /^show fix\b/i.test(s.name));
  const tryIt = findStop(stops, (s) => /^try it yourself\b/i.test(s.name));

  expect(taskPicker, 'task picker is in the Tab order').toBeGreaterThanOrEqual(0);
  expect(summon, 'Play/Pause is in the Tab order').toBeGreaterThanOrEqual(0);
  expect(back, 'Step back is in the Tab order').toBeGreaterThanOrEqual(0);
  expect(forward, 'Step forward is in the Tab order').toBeGreaterThanOrEqual(0);
  expect(speed, 'the speed control is in the Tab order').toBeGreaterThanOrEqual(0);
  expect(fix, 'Show fix is in the Tab order').toBeGreaterThanOrEqual(0);
  expect(tryIt, 'Try it yourself is in the Tab order').toBeGreaterThanOrEqual(0);

  expect(taskPicker, 'task picker comes before the replay controls').toBeLessThan(summon);
  expect(summon, 'Play precedes Step back').toBeLessThan(back);
  expect(back, 'Step back precedes Step forward').toBeLessThan(forward);
});

test('keyboard: the high-contrast toggle is reachable from the top of the page', async ({ page }) => {
  await gotoApp(page);

  let found = false;
  for (let i = 0; i < 25; i += 1) {
    const stop = await tabStop(page);
    if (/^high.?\s?contrast\b/i.test(stop.name) || stop.testId === 'high-contrast') {
      found = true;
      break;
    }
    if (stop.tag === 'body' || stop.tag === 'html') break;
  }

  expect(found, 'the high-contrast toggle is reachable with Tab').toBe(true);
});

test('keyboard: every control is operable with Enter or Space', async ({ page }) => {
  await gotoApp(page);

  // Step controls: keyboard stepping moves the current step marker.
  const start = await currentStepNumber(page);
  await keyboardActivate(page, stepForward(page));
  await expect.poll(() => currentStepNumber(page)).toBe(start + 1);
  await keyboardActivate(page, stepForward(page));
  await expect.poll(() => currentStepNumber(page)).toBe(start + 2);
  await keyboardActivate(page, stepBack(page));
  await expect.poll(() => currentStepNumber(page)).toBe(start + 1);

  // Play starts replaying: the polite region announces the first step.
  const live = await liveRegion(page);
  const announcementBefore = (await live.innerText()).replace(/\s+/g, ' ').trim();
  const summon = summonPause(page);
  await expect(summon).toHaveText(/play/i);
  await keyboardActivate(page, summon);
  await expect.poll(async () => (await live.innerText()).replace(/\s+/g, ' ').trim()).not.toBe(announcementBefore);

  // Speed: a native select responds to type-ahead, otherwise a 2× button is pressed.
  const speedSelect = page.getByRole('combobox', { name: /speed/i });
  if ((await speedSelect.count()) > 0) {
    await speedSelect.focus();
    const initial = await selectedLabel(speedSelect);
    const labels = await speedSelect.evaluate((el) =>
      el instanceof HTMLSelectElement ? Array.from(el.options).map((option) => option.text.trim()) : [],
    );
    const next = labels[(labels.indexOf(initial) + 1) % labels.length];
    if (next === undefined) throw new Error('the speed control has no options');
    await speedSelect.pressSequentially(next);
    await expect.poll(() => selectedLabel(speedSelect)).toBe(next);
  } else {
    const double = page.getByRole('button', { name: /2×|2x/i }).first();
    await keyboardActivate(page, double);
    await expect(double).toHaveAttribute('aria-pressed', 'true');
  }

  // High-contrast toggle flips the theme attribute and aria-pressed.
  const contrast = highContrast(page);
  await keyboardActivate(page, contrast);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'high-contrast');
  await expect(contrast).toHaveAttribute('aria-pressed', 'true');
  await keyboardActivate(page, contrast, 'Space');
  await expect(contrast).toHaveAttribute('aria-pressed', 'false');

  // Show fix switches to the fixed task; the controls row and theme toggle stay mounted.
  await keyboardActivate(page, showFix(page));
  await expect(page.locator('[data-testid="task-title"]')).toContainText(/fixed/i);
  await expect(page.locator('[data-testid="fix-panel"]')).toBeVisible();
  await expect(highContrast(page)).toBeVisible();
  await expect(summonPause(page)).toBeVisible();
});

test('keyboard: Try it yourself opens the fixture in a new tab', async ({ page }) => {
  await gotoApp(page);

  const popupPromise = page.waitForEvent('popup');
  await keyboardActivate(page, tryItYourself(page));
  const popup = await popupPromise;

  await expect(popup).toHaveURL(/cursed-checkout/);
  await popup.close();
});

test('findings use <h3> headings and their Jump to step links move the current step', async ({ page }) => {
  await gotoApp(page);

  const panel = await findings(page);
  await expect(panel).toBeVisible();

  const heading = panel.getByRole('heading', { level: 3 }).first();
  await expect(heading).toBeVisible();

  const jump = panel.getByRole('link', { name: /jump to step/i }).first();
  await expect(jump).toBeVisible();

  const label = (await jump.innerText()).replace(/\s+/g, ' ').trim();
  const stepNumber = /(\d+)/.exec(label)?.[1];
  expect(stepNumber, 'the Jump to step link names its step number').toBeTruthy();

  const href = await jump.getAttribute('href');
  expect(href, 'the Jump to step link has a fragment target').toMatch(/^#.+/);
  const target = page.locator(href ?? '');
  await expect(target).toBeVisible();
  await expect(target).toContainText(`Step ${stepNumber}`);

  await keyboardActivate(page, jump);
  await expect
    .poll(async () => await page.locator('[aria-current="step"]').innerText())
    .toContain(`Step ${stepNumber}`);
});

test('backwards-wisp: the arrow, the summary and the step text appear, and add no tab stops', async ({ page }) => {
  await withBackwardsStep(page);
  await gotoApp(page);

  // Node 5061ba0a#3 is the destination of the flagged step; its tile carries the arrow's title.
  const tile = page.locator('[data-testid="maze-tile"][data-node="5061ba0a#3"]');
  await expect(tile.locator('title', { hasText: 'Focus jumped backwards' })).toHaveCount(1);

  // The same fact as text in the trace list (the nonvisual twin of the arrow).
  await expect(page.locator('#step-3')).toContainText('the keyboard jumped backwards');

  const panel = await findings(page);
  const summary = panel.locator('[data-testid="backwards-focus-summary"]');
  await expect(summary).toBeVisible();
  await expect(summary).toContainText('1 step where the keyboard jumped backwards');
  await expect(summary).toContainText('hint');
  await expect(summary.getByRole('heading', { name: 'Keyboard order hints' })).toBeVisible();

  // Reachable in tab order: from the last finding's link, Tab moves on past the summary (it is
  // plain text, so it is read in order rather than being a tab stop) and focus is not trapped.
  const lastJump = panel.getByRole('link', { name: /jump to step/i }).last();
  await lastJump.focus();
  await expect(lastJump).toBeFocused();
  const before = await page.evaluate(() =>
    document.activeElement?.compareDocumentPosition(
      document.querySelector('[data-testid="backwards-focus-summary"]') as Node,
    ),
  );
  // 4 = DOCUMENT_POSITION_FOLLOWING: the summary comes after the last finding link in DOM order.
  expect((before ?? 0) & 4).toBe(4);
  await page.keyboard.press('Tab');
  await expect(lastJump).not.toBeFocused();

  // Nothing this feature adds takes a positive tabindex, or any tabindex at all.
  const tabindexed = await page.evaluate(() =>
    Array.from(
      document.querySelectorAll(
        '[data-testid="backwards-focus-summary"] [tabindex], [data-testid="backwards-focus-summary"][tabindex], [data-node="5061ba0a#3"] [tabindex]',
      ),
    ).map((el) => el.getAttribute('tabindex')),
  );
  expect(tabindexed).toEqual([]);
  const positive = await page.evaluate(
    () =>
      Array.from(document.querySelectorAll('[tabindex]')).filter((el) => Number(el.getAttribute('tabindex')) > 0)
        .length,
  );
  expect(positive).toBe(0);
});
