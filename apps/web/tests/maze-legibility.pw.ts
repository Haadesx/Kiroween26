import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Trace } from '@tabquest/core';
import { currentStepNumber, gotoApp, stepItems } from './helpers';

/** The golden trace the app bundles for the fixed checkout (built from this same file). */
function fixedGolden(): Trace {
  const path = fileURLToPath(new URL('../../../traces/golden/cursed-checkout-fixed.trace.json', import.meta.url));
  return JSON.parse(readFileSync(path, 'utf8')) as Trace;
}

/**
 * The judge's mobile pass over the maze (G-30):
 * (a) at 375 px the payoff room must be scrolled into view on every replay step,
 * (b) the parts of the graph the replay never reaches sit behind one real toggle,
 * (c) a tile label is drawn in full instead of being clipped,
 * (d) the blocked finding names the element that holds focus and why.
 */

const MOBILE = { width: 375, height: 667 };

function viewportBox(page: Page): Locator {
  return page.getByTestId('maze-viewport');
}

/** Rooms the maze has drawn: only replayed ones until the full graph is opened. */
function rooms(page: Page): Locator {
  return page.locator('[data-testid="maze-room"]');
}

test.use({ viewport: MOBILE });

test('mobile: automatic advancement scrolls the pane, never the document', async ({ page }) => {
  // The suite defaults to reduced motion, and app autoplay is decoration that skips it.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await gotoApp(page);
  const viewport = viewportBox(page);
  await expect(viewport).toBeVisible();

  // Autoplay starts once the maze is on screen (#100; it waits below the case story). Whatever it
  // does to the maze, the page itself must stay put: a visitor must not be dragged on every tick.
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.maze-pane').scrollIntoViewIfNeeded();
  const documentScroll = () => page.evaluate(() => window.scrollY);
  const paneScroll = () => viewport.evaluate((element) => element.scrollTop);
  const stepNumber = () => currentStepNumber(page);

  // The display fonts landing re-wrap the story above the maze; let that settle before measuring.
  await page.evaluate(() => document.fonts.ready);
  const documentBefore = await documentScroll();
  const paneBefore = await paneScroll();
  const stepBefore = await stepNumber();

  // Wait for the replay clock to move at least two steps by itself.
  await expect
    .poll(stepNumber, { message: 'autoplay did not advance the replay', timeout: 10_000 })
    .toBeGreaterThan(stepBefore + 1);

  expect(await documentScroll(), 'the document must not move while autoplay scrolls the pane').toBe(documentBefore);
  expect(await paneScroll(), 'the pane follows the wisp').not.toBe(paneBefore);
});

test('mobile: every replay step brings the wisp room into view', async ({ page }) => {
  await gotoApp(page);
  const viewport = viewportBox(page);
  await expect(viewport).toBeVisible();

  // Reduced motion (the suite default) means the replay loads paused on step 1, and ArrowRight
  // steps it without moving focus — clicking a control would scroll the document by itself and
  // muddy the assertion below.

  const roomCount = await rooms(page).count();
  expect(roomCount, 'the golden traces draw at least one room').toBeGreaterThan(0);

  const total = await (await stepItems(page)).count();
  expect(total, 'the replay has steps to walk').toBeGreaterThan(3);

  // How much of the wisp tile sits inside the scroll region, as a fraction of the tile. The scroll
  // is smooth when motion is allowed, so this is polled until it settles rather than sampled once.
  const visibleFraction = async (): Promise<number> => {
    const box = await viewport.boundingBox();
    const tile = await page.getByTestId('wisp').boundingBox();
    if (box === null || tile === null) return 0;
    const visibleX = Math.min(tile.x + tile.width, box.x + box.width) - Math.max(tile.x, box.x);
    const visibleY = Math.min(tile.y + tile.height, box.y + box.height) - Math.max(tile.y, box.y);
    return Math.min(visibleX / tile.width, visibleY / tile.height);
  };

  const documentScroll = () => page.evaluate(() => window.scrollY);
  const documentBefore = await documentScroll();

  for (let step = 1; step <= Math.min(total, 8); step += 1) {
    // The wisp stands inside its room, so a visible wisp proves the room was scrolled into view.
    await expect
      .poll(visibleFraction, { message: `step ${step}: the wisp's room was not scrolled into view`, timeout: 5000 })
      .toBeGreaterThan(0.5);

    if (step < Math.min(total, 8)) {
      await page.keyboard.press('ArrowRight');
      await expect
        .poll(async () => currentStepNumber(page), { message: `step counter advanced past ${step}` })
        .toBe(step + 1);
    }
  }

  expect(await documentScroll(), 'stepping must not scroll the document').toBe(documentBefore);
});

test('mobile: the unvisited graph sits behind one real toggle, off by default', async ({ page }) => {
  await gotoApp(page);
  const toggle = page.getByTestId('maze-full-graph-toggle');
  const viewport = viewportBox(page);

  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveRole('button');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  const controls = await toggle.getAttribute('aria-controls');
  expect(controls, 'the button names the region it expands').toBeTruthy();
  await expect(page.locator(`#${controls ?? ''}`)).toBeVisible();
  await expect(viewport).toHaveAttribute('data-full-graph', 'false');

  const collapsedRooms = await rooms(page).count();
  const collapsedVariants = await page.locator('[data-testid="maze-variant"]').count();
  await expect(page.locator('[data-testid="maze-folded"]')).toHaveCount(0);

  await toggle.click();

  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(viewport).toHaveAttribute('data-full-graph', 'true');
  expect(await rooms(page).count(), 'the full graph draws at least as many rooms').toBeGreaterThanOrEqual(
    collapsedRooms,
  );
  expect(
    await page.locator('[data-testid="maze-variant"]').count(),
    'the full graph draws the variants the replay never visited',
  ).toBeGreaterThan(collapsedVariants);

  // Plain words: no engine vocabulary left in the visible map.
  const text = (await page.getByTestId('maze-svg').textContent()) ?? '';
  expect(text).not.toMatch(/\bring \d/i);
  expect(text).not.toMatch(/\d+ tiles/);
  expect(text).not.toContain('tiles folded');
  expect(text).toContain('stops');
  expect(text).not.toContain('focus stops');
  expect(text).not.toContain('Tab loop');
});

test('mobile: tile labels are drawn in full instead of clipped', async ({ page }) => {
  await gotoApp(page);
  const tiles = page.locator('[data-testid="maze-tile"]');
  await expect(tiles.first()).toBeVisible();

  const count = await tiles.count();
  expect(count).toBeGreaterThan(0);

  for (let index = 0; index < count; index += 1) {
    const tile = tiles.nth(index);
    const tileBox = await tile.locator('rect').first().boundingBox();
    const labelBox = await tile.locator('text').first().boundingBox();
    if (tileBox === null || labelBox === null) continue;

    const label = (await tile.locator('text').first().textContent()) ?? '';
    expect(label, `tile ${index} still elides its label`).not.toContain('…');
    expect(labelBox.x, `tile ${index} label starts inside its tile`).toBeGreaterThanOrEqual(tileBox.x);
    expect(
      labelBox.x + labelBox.width,
      `tile ${index} label (${label}) runs past the right edge of its tile`,
    ).toBeLessThanOrEqual(tileBox.x + tileBox.width + 1);
  }

  // The role line is short enough to fit; it used to be pushed out by a suffix.
  const meta = (await tiles.first().locator('text').last().textContent()) ?? '';
  expect(meta.length, `the role line "${meta}" must fit a 132 px tile`).toBeLessThanOrEqual(22);
});

test('mobile: the longest recorded name is drawn in full, not ellipsised', async ({ page }) => {
  // Resolve the node from the trace the app bundles rather than pinning a name: the goldens are
  // re-recorded and their labels change (this one did, twice). The confirmation page's <main> is
  // the longest real accessible name in the bundle.
  const trace = fixedGolden();
  const confirmation = Object.entries(trace.nodes).find(([, node]) => node.focus.selector === '#confirmation');
  expect(confirmation, 'the fixed golden trace records #confirmation').toBeDefined();
  const [nodeId, node] = confirmation!;
  const recorded = node.focus.name.replace(/\s+/g, ' ').trim();
  expect(recorded.length, 'this test is pointless on a short name').toBeGreaterThan(3 * 17);

  await gotoApp(page);
  await page.locator('#task-select').selectOption('cursed-checkout-fixed');
  await expect(page.getByTestId('task-title')).toContainText('fixed', { timeout: 5000 });

  // The confirmation page is only reachable through the replay, so the graph must be shown for the
  // tile to be drawn at all.
  await page.getByTestId('maze-full-graph-toggle').click();
  const tile = page.locator(`[data-testid="maze-tile"][data-node="${nodeId}"]`);
  await expect(tile).toHaveCount(1);

  const lines = await tile.locator('text').allTextContents();
  const name = lines.slice(0, -1).join(' '); // the last line is the role
  expect(name, 'the drawn lines must be the recorded name, not a truncation').toBe(recorded);
  expect(name).not.toContain('…');

  const tileBox = await tile.locator('rect').first().boundingBox();
  for (const line of await tile.locator('text').all()) {
    const lineBox = await line.boundingBox();
    if (tileBox === null || lineBox === null) continue;
    expect(lineBox.y, 'a label line sits inside its tile').toBeGreaterThanOrEqual(tileBox.y);
    expect(lineBox.y + lineBox.height).toBeLessThanOrEqual(tileBox.y + tileBox.height + 1);
  }
});
