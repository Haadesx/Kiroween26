#!/usr/bin/env node
// Judge-experience QA against the deployed site (G-33).
//
//   node apps/web/scripts/qa-live.mjs [url]
//
// Runs the 60-second tour keyboard-only at three viewport sizes, reports the things a judge
// would hit (metadata, maze readability, overflow, off-screen controls, focus after a task
// switch, the Try it yourself popup under the Pages base path) and writes
// docs/screenshots/qa-<width>.png. Needs Playwright from the workspace root and Chromium
// installed: `pnpm --filter @tabquest/web exec playwright install chromium`.
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const DEFAULT_URL = 'https://haadesx.github.io/Kiroween26/';
const url = process.argv[2] ?? DEFAULT_URL;
const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, '../../../docs/screenshots');
mkdirSync(outDir, { recursive: true });

const VIEWPORTS = [
  { name: '375', width: 375, height: 812 },
  { name: '1280', width: 1280, height: 800 },
  { name: '1920', width: 1920, height: 1080 },
];

const browser = await chromium.launch();
for (const vp of VIEWPORTS) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto(url, { waitUntil: 'load' });

  const facts = await page.evaluate(() => {
    const svg = document.querySelector('[data-testid="maze-svg"]');
    const region = document.querySelector('[data-testid="maze-viewport"]');
    const pane = document.querySelector('.maze-pane')?.getBoundingClientRect();
    const trace = document.querySelector('.trace-pane')?.getBoundingClientRect();
    const text = svg ? Array.from(svg.querySelectorAll('text')) : [];
    const heights = text.map((node) => node.getBoundingClientRect().height).filter((h) => h > 0);
    const icon = document.querySelector('link[rel="icon"]');
    const description = document.querySelector('meta[name="description"]');
    return {
      title: document.title,
      descriptionLength: description?.getAttribute('content')?.length ?? 0,
      icon: icon?.getAttribute('href')?.startsWith('data:') ? 'inline data URI' : (icon?.getAttribute('href') ?? ''),
      maze: svg
        ? { w: Math.round(svg.getBoundingClientRect().width), h: Math.round(svg.getBoundingClientRect().height) }
        : null,
      mazeScroll:
        region === null
          ? null
          : {
              label: (region.getAttribute('aria-label') ?? '').slice(0, 24),
              tabindex: region.getAttribute('tabindex'),
              scrollable: region.scrollWidth > region.clientWidth + 1 || region.scrollHeight > region.clientHeight + 1,
            },
      // How many tab stops the drawing contributes: the maze must own exactly one scroll group.
      mazeTabStops: document.querySelectorAll(
        '[data-testid="maze-viewport"][tabindex], [data-testid="maze-scroll"][tabindex], [data-testid="maze-svg"][tabindex]',
      ).length,
      smallestMazeText: heights.length === 0 ? null : Number(Math.min(...heights).toFixed(1)),
      stacked: pane !== undefined && trace !== undefined ? trace.top >= pane.bottom - 1 : null,
      pageOverflowX: document.scrollingElement === null ? 0 : document.scrollingElement.scrollWidth - window.innerWidth,
      offscreenControls: Array.from(document.querySelectorAll('main button, main a, main select, main [tabindex="0"]'))
        .filter((element) => {
          const r = element.getBoundingClientRect();
          return r.width > 0 && (r.left < -1 || r.right > window.innerWidth + 1);
        })
        .map((element) => (element.textContent ?? '').trim().slice(0, 30)),
    };
  });

  // The tour, keyboard only, starting from a fresh load.
  await page.keyboard.press('Tab');
  const firstStop = await page.evaluate(() => (document.activeElement?.textContent ?? '').trim());
  await page.keyboard.press('Enter');
  let tourOpened = false;
  for (let press = 0; press < 20 && !tourOpened; press += 1) {
    const isSummary = await page.evaluate(() => {
      const element = document.activeElement;
      return element?.tagName === 'SUMMARY' && /60-second tour/i.test(element.textContent ?? '');
    });
    if (isSummary) {
      const scrollBefore = await page.evaluate(() => window.scrollY);
      await page.keyboard.press('Enter');
      tourOpened = await page.evaluate(() => document.querySelector('[data-testid="judges-tour"]')?.open === true);
      facts.tourScrollShift = (await page.evaluate(() => window.scrollY)) - scrollBefore;
      break;
    }
    await page.keyboard.press('Tab');
  }

  // Summon with Space from main, then step with the arrow keys.
  await page.evaluate(() => document.getElementById('main')?.focus());
  await page.keyboard.press('Space');
  facts.summonStarted = (await page.getByRole('button', { name: 'Pause' }).count()) > 0;
  await page.keyboard.press('Space');
  const beforeStep = await page.evaluate(() => document.querySelector('[aria-current="step"]')?.id ?? '');
  await page.keyboard.press('ArrowRight');
  const afterStep = await page.evaluate(() => document.querySelector('[aria-current="step"]')?.id ?? '');

  // Capture the shell while the maze is still mounted: switching to a task without a trace
  // would replace it with "No maze map yet", which is exactly the thing this screenshot is for.
  facts.mazeVisibleAtCapture = await page.getByTestId('maze-svg').isVisible();
  await page.screenshot({ path: resolve(outDir, `qa-${vp.name}.png`), fullPage: true });

  // Show fix: focus must not fall to the body.
  await page.getByRole('button', { name: 'Show fix' }).focus();
  await page.keyboard.press('Space');
  const afterFix = await page.evaluate(() => ({
    task: document.querySelector('[data-testid="task-title"]')?.textContent ?? '',
    focus: document.activeElement?.id ?? document.activeElement?.tagName ?? '',
    wayBack: document.querySelector('[data-testid="back-to-recorded-task"]') !== null,
  }));

  // Try it yourself under the deployed base path.
  const tryIt = page.getByRole('link', { name: /Try it yourself/i });
  const href = await tryIt.getAttribute('href');
  const popupPromise = page.waitForEvent('popup', { timeout: 5000 }).catch(() => null);
  await tryIt.focus();
  await page.keyboard.press('Enter');
  const popup = await popupPromise;
  const popupUrl = popup === null ? 'no popup' : popup.url();
  await popup?.close();

  console.log(
    JSON.stringify(
      {
        viewport: `${vp.width}x${vp.height}`,
        ...facts,
        firstTabStop: firstStop,
        tourOpened,
        step: `${beforeStep} -> ${afterStep}`,
        afterShowFix: afterFix,
        tryIt: { href, popupUrl },
        pageErrors: errors,
      },
      null,
      2,
    ),
  );
  await context.close();
}
await browser.close();
