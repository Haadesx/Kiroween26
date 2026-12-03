import { expect, test, type Page } from '@playwright/test';
import { seriousViolations } from './feature-helpers';
import { currentStepNumber, gotoApp, keyboardActivate, summonPause } from './helpers';

/**
 * Fake-time budget for one axe scan. The scan starts at most 100 ms after a 900 ms step tick, so
 * 600 ms cannot reach the next tick.
 */
const AXE_FAKE_MS_BUDGET = 600;

/**
 * axe-core yields between its rules with 0-1 ms `setTimeout`s, which a paused fake clock never
 * fires. Instead of resuming the clock (a real-time race against the replay), advance it 1 ms at a
 * time while the scan runs. Each `runFor` is page script, so it queues behind axe's own work and
 * the fake time spent tracks the scan's yields, not wall-clock speed.
 */
async function axeOnControlledClock(page: Page): Promise<string[]> {
  // Legacy mode skips the cross-frame merge, so prove there is no frame here for it to miss. The one
  // exception is the page pane's frame: it shows the broken page on purpose, inert and aria-hidden,
  // so it is not part of the app a visitor operates.
  await expect(page.locator('iframe:not([data-testid="page-pane"] iframe)')).toHaveCount(0);
  await expect(page.locator('[data-testid="page-pane"] [inert][aria-hidden="true"] iframe')).toHaveCount(1);
  let settled = false;
  const scan = seriousViolations(page, { legacyMode: true, skipFrames: true }).finally(() => {
    settled = true;
  });
  // A scan still pending when the budget throws would otherwise reject unobserved at page close.
  scan.catch(() => undefined);
  for (let spent = 0; !settled; spent += 1) {
    if (spent >= AXE_FAKE_MS_BUDGET) {
      throw new Error(
        `axe did not finish within ${AXE_FAKE_MS_BUDGET} ms of fake time; raise AXE_FAKE_MS_BUDGET only while it stays below one replay step`,
      );
    }
    await page.clock.runFor(1);
  }
  return scan;
}

test('judge first 10s: the verdict strip is derived and the tour is open', async ({ page }) => {
  await gotoApp(page);

  const headline = page.getByTestId('judge-headline');
  await expect(headline).toBeVisible();
  // Scoped to what the fixture gate actually checks, not "zero violations of everything".
  await expect(headline).toContainText('axe ✓ 0 serious/critical WCAG A/AA violations');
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

  // The case story sits above the maze, so nothing plays while the judge is still reading it...
  await page.waitForTimeout(400);
  await expect(page.getByRole('button', { name: 'Summon' })).toBeVisible();
  await expect(page.locator('[aria-current="step"]')).toHaveAttribute('id', 'step-1');
  // ...and autoplay starts, without a key press, once the maze is on screen...
  await page.locator('.maze-pane').scrollIntoViewIfNeeded();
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
  await expect(headline).toContainText("Keyboard user ✗ can't place an order");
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

test('judge first 10s: autoplay keeps focus, pauses on request, and stays axe clean in motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // The replay clock is what this test is about, so drive it with Playwright's fake clock instead
  // of sleeping: paused from the first frame, it only moves when the test advances it.
  await page.clock.install({ time: new Date('2026-12-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-12-01T00:00:01Z'));
  await gotoApp(page);

  // Tab order is unchanged by the autoplay: the skip link is still the first stop.
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: /skip to main/i })).toBeFocused();

  // The timer advances the cursor without ever calling focus(), so a focused control keeps focus.
  const toggle = summonPause(page);
  await toggle.focus();
  await expect(toggle).toHaveText(/Pause/);
  const startedAt = await currentStepNumber(page);
  // Two ticks of the 900 ms step timer. Advance in 100 ms slices so no slice can fire more than
  // one tick, and stop on the first slice where the cursor has moved two steps.
  await expect
    .poll(
      async () => {
        await page.clock.runFor(100);
        return currentStepNumber(page);
      },
      { message: 'the cursor must advance two steps on two ticks of the replay clock', intervals: [20] },
    )
    .toBe(startedAt + 2);
  await expect(toggle).toBeFocused();

  // The scan happens while the replay is genuinely running, not after it has been stopped.
  await expect(toggle).toHaveText(/Pause/);
  const inMotion = await axeOnControlledClock(page);
  // The scan spent less fake time than one step timer, so no tick fired: the replay is still
  // playing on the same step, with two ticks left before its last one.
  await expect(toggle, 'the replay must still be playing when the scan ends').toHaveText(/Pause/);
  expect(await currentStepNumber(page), 'no replay tick may fire during the scan').toBe(startedAt + 2);
  expect(inMotion, `Serious/critical axe violations while the replay is in motion:\n${inMotion.join('\n')}`).toEqual(
    [],
  );

  // Pause stops it: the cursor must not move afterwards.
  await page.keyboard.press(' ');
  await expect(toggle).toHaveText(/Summon/);
  const frozen = await currentStepNumber(page);
  // Two full ticks' worth of replay time pass on the fake clock; a paused replay must ignore them.
  await page.clock.runFor(1800);
  // A tick that did fire would commit in React's next scheduler task (a MessageChannel message,
  // which the fake clock does not control); queue one behind it so the read below sees it.
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => done();
        channel.port2.postMessage(null);
      }),
  );
  expect(await currentStepNumber(page), 'a paused replay must not advance').toBe(frozen);
});

test('judge first 10s: the dot-matrix reveal never holds the keyboard and never shows under reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.install({ time: new Date('2026-12-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-12-01T00:00:01Z'));
  await gotoApp(page);

  // With the clock paused the reveal would stay up: it is decoration, so it never takes focus or
  // pointer events, and the first key press both reaches the page and ends it.
  const reveal = page.getByTestId('dot-reveal');
  await expect(reveal).toHaveAttribute('aria-hidden', 'true');
  await expect(reveal).toHaveCSS('pointer-events', 'none');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: /skip to main/i });
  await expect(skip).toBeFocused();
  // The skip link's ring sits on the desk, so it takes the desk amber (11:1), not paper's ochre.
  await expect(skip).toHaveCSS('outline-color', 'rgb(255, 203, 92)');
  await expect(reveal).toHaveAttribute('data-phase', 'leave');
  // The hand-over arms the autoplay, which starts once the maze is on screen.
  await page.locator('.maze-pane').scrollIntoViewIfNeeded();
  await expect(summonPause(page)).toHaveText(/Pause/);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await gotoApp(page);
  await expect(page.getByTestId('dot-reveal')).toHaveCount(0);
});
