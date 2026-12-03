#!/usr/bin/env node
/**
 * Screenshots each task's page as it loads, for the app's "The page" pane (public/pages/<task>.jpg).
 * A still, not a live frame: it runs no third-party script with the app's origin, it cannot show the
 * app itself when a server falls back to index.html, and it is honestly the starting page.
 *
 * Same width as the explorer (packages/explorer/src/reset.ts). Fonts differ between machines (the
 * golden traces come from CI on Linux), so the trace's own rects can miss the control in this still:
 * each starting-state node is located again here, in the captured page, and its box is written to
 * src/app/pageRects.generated.json for the ring and the problem boxes. Needs the full site served:
 *   BASE=/ node scripts/build-site.mjs && (cd apps/web && vite preview --port 47410)
 *   SITE=http://127.0.0.1:47410/ node apps/web/scripts/capture-pages.mjs
 */
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SITE = process.env.SITE ?? 'http://127.0.0.1:47410/';
const web = join(import.meta.dirname, '..');
const out = join(web, 'public/pages');
mkdirSync(out, { recursive: true });

// Each TASKS entry in loadTraces.ts has its id first and its fixturePath a few lines below.
const source = readFileSync(join(web, 'src/trace/loadTraces.ts'), 'utf8');
const tasks = [...source.matchAll(/id: '([a-z0-9-]+)',[\s\S]*?fixturePath: '([^']+)'/g)].map(([, id, path]) => ({
  id,
  path,
}));
if (tasks.length < 3) throw new Error(`found only ${tasks.length} tasks in loadTraces.ts`);

const repo = join(web, '../..');
// The trace the app shows for each task: golden for our pages, the real-world recordings otherwise.
function traceFor(id) {
  const golden = join(repo, 'traces/golden', `${id}.trace.json`);
  if (existsSync(golden)) return JSON.parse(readFileSync(golden, 'utf8'));
  const [, name, fixed] = id.match(/^(.*?)(-fixed)?$/);
  const file = join(repo, 'examples/real-world', name, `${fixed ? 'after' : 'before'}.trace.json`);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
}
const rects = {};

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1280, height: 720 },
  locale: 'en-US',
  reducedMotion: 'reduce',
});
for (const { id, path } of tasks) {
  await page.goto(`${SITE}fixtures/${path}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  const title = await page.title();
  if (title.startsWith('TabQuest —')) throw new Error(`${id}: ${path} served the app, not the page`);
  const height = Math.min(1600, await page.evaluate(() => document.documentElement.scrollHeight));
  await page.screenshot({
    path: join(out, `${id}.jpg`),
    quality: 80,
    clip: { x: 0, y: 0, width: 1280, height },
    fullPage: true,
  });
  const trace = traceFor(id);
  rects[id] = {};
  for (const [nodeId, { focus }] of Object.entries(trace?.nodes ?? {})) {
    if (!focus.rect || focus.isBody) continue;
    // Playwright resolves the explorer's role=… selectors; a control not on the starting page has no box.
    const box = await page
      .locator(focus.selector)
      .first()
      .boundingBox({ timeout: 500 })
      .catch(() => null);
    if (box)
      rects[id][nodeId] = {
        x: Math.round(box.x),
        y: Math.round(box.y),
        w: Math.round(box.width),
        h: Math.round(box.height),
      };
  }
  console.log(`${id}: ${title} (${Object.keys(rects[id]).length} controls located)`);
}
await browser.close();
writeFileSync(join(web, 'src/app/pageRects.generated.json'), `${JSON.stringify(rects, null, 2)}\n`);
