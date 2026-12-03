#!/usr/bin/env node
/**
 * Screenshots each task's page as it loads, for the app's "The page" pane (public/pages/<task>.jpg).
 * A still, not a live frame: it runs no third-party script with the app's origin, it cannot show the
 * app itself when a server falls back to index.html, and it is honestly the starting page.
 *
 * Same width and browser as the explorer (packages/explorer/src/reset.ts), so the traces' focus
 * rects land on the right controls. Needs the full site served:
 *   BASE=/ node scripts/build-site.mjs && (cd apps/web && vite preview --port 47410)
 *   SITE=http://127.0.0.1:47410/ node apps/web/scripts/capture-pages.mjs
 */
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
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
  console.log(`${id}: ${title}`);
}
await browser.close();
