import { expect, test, type Locator, type Page } from '@playwright/test';
import { currentStepNumber, gotoApp, stepForward, stepItems } from './helpers';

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

test('mobile: every replay step brings the wisp room into view', async ({ page }) => {
  await gotoApp(page);
  const viewport = viewportBox(page);
  await expect(viewport).toBeVisible();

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

  for (let step = 1; step <= Math.min(total, 8); step += 1) {
    // The wisp stands inside its room, so a visible wisp proves the room was scrolled into view.
    await expect
      .poll(visibleFraction, { message: `step ${step}: the wisp's room was not scrolled into view`, timeout: 5000 })
      .toBeGreaterThan(0.5);

    if (step < Math.min(total, 8)) {
      await stepForward(page).click();
      await expect(stepForward(page)).toBeVisible();
      await expect
        .poll(async () => currentStepNumber(page), { message: `step counter advanced past ${step}` })
        .toBe(step + 1);
    }
  }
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
  expect(text).toContain('focus stops');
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

test('mobile: the blocked finding names what holds focus and why', async ({ page }) => {
  await gotoApp(page);
  await page.getByTestId('maze-full-graph-toggle').click();
  const blocked = page.locator('[data-testid="finding-marker"][data-kind="blocked"]');

  await expect(blocked).toBeVisible();
  const text = (await blocked.textContent()) ?? '';
  expect(text).toMatch(/unreachable|not a button/);
  expect(text).toMatch(/holds focus|is a </);

  // The badge text must fit inside its own rounded rect, or the judge reads a cut sentence.
  const badgeBox = await blocked.boundingBox();
  for (const line of await blocked.locator('text').all()) {
    const lineBox = await line.boundingBox();
    if (badgeBox === null || lineBox === null) continue;
    expect(
      lineBox.x + lineBox.width,
      `blocked badge line "${(await line.textContent()) ?? ''}" runs past the badge`,
    ).toBeLessThanOrEqual(badgeBox.x + badgeBox.width + 1);
  }

  const title = (await blocked.locator('title').textContent()) ?? '';
  expect(title).toMatch(/was never reached/);
  expect(title).toMatch(/\((textbox|button|link)\)/);
});
