#!/usr/bin/env node
/**
 * Renders apps/web/public/og-card.png (1200x630) from a real HTML page (G-40).
 *
 * The card is drawn, not screenshotted from the app: a 1200x630 frame with the logo, the
 * one-liner and a stylised slice of the maze in the product's own palette. It renders at
 * deviceScaleFactor 2 and is downsampled to exactly 1200x630 so the type stays crisp on the
 * social card.
 *
 * Usage: node scripts/render-og.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '..');
const OUT_DIR = join(ROOT, 'apps/web/public');
const OUT_FILE = join(OUT_DIR, 'og-card.png');
const WIDTH = 1200;
const HEIGHT = 630;

/** A wisp: the flame the product follows. */
const WISP = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.4c3.2 4.2 6.4 6.9 6.4 10.6a6.4 6.4 0 1 1-12.8 0C5.6 8.3 8.8 5.6 12 1.4z" fill="#ffd479"/><path d="M12 7.4c1.5 2 2.6 3.4 2.6 5.1a2.6 2.6 0 1 1-5.2 0c0-1.7 1.1-3.1 2.6-5.1z" fill="#fff6e0"/></svg>`;

/** Six tile labels from the sample trace, so the art reads like the real maze. */
const PAGE_TILES = [
  ['Page start', 'body'],
  ['Skip to cart', 'link'],
  ['Potions & Peril', 'link'],
  ['Remove Ghost L.', 'button'],
  ['Remove Spirit B.', 'button'],
  ['Checkout', 'button'],
];

const TRAP_TILES = [
  ['Email', 'textbox'],
  ['Join', 'button'],
];

function tile([name, role], x, y, width = 150) {
  return `<g transform="translate(${x} ${y})">
    <rect width="${width}" height="86" rx="9" fill="#221733" stroke="#7a68a4" stroke-width="1.6"/>
    <text x="12" y="34" fill="#f6efdf" font-size="15" font-weight="600">${name}</text>
    <text x="12" y="64" fill="#cfc3ae" font-size="12">${role}</text>
  </g>`;
}

const lantern = (x, y) => `<g transform="translate(${x} ${y})">
    <circle r="13" fill="#ffd479" opacity="0.22"/>
    <rect x="-6" y="-10" width="12" height="20" rx="4" fill="#10261b" stroke="#9ff0bd" stroke-width="1.8"/>
    <circle r="3" fill="#ffd479"/>
  </g>`;

const mazeArt = `
<svg viewBox="0 0 760 470" role="img" aria-label="TabQuest maze: a page room, the Join the Coven trap and a lantern path to the exit">
  <!-- Page room -->
  <rect x="4" y="4" width="472" height="400" rx="16" fill="#171021" stroke="#cfc3ae" stroke-width="3" stroke-dasharray="12 8"/>
  <text x="24" y="42" fill="#f6efdf" font-family="Georgia, serif" font-size="24" font-weight="700">Page</text>
  <text x="24" y="64" fill="#cfc3ae" font-size="13">page · 6 tiles</text>
  ${PAGE_TILES.map((label, index) => tile(label, 24 + (index % 2) * 170, 84 + Math.floor(index / 2) * 100)).join('')}

  <!-- The trap -->
  <rect x="490" y="4" width="266" height="400" rx="16" fill="#3b0f1c" stroke="#ff8f8f" stroke-width="4"/>
  <text x="510" y="42" fill="#f6efdf" font-family="Georgia, serif" font-size="22" font-weight="700">Join the Coven</text>
  <text x="510" y="64" fill="#cfc3ae" font-size="13">dialog · 2 tiles</text>
  ${TRAP_TILES.map((label, index) => tile(label, 510 + index * 117, 84, 105)).join('')}
  <g transform="translate(623 250)">
    <circle r="46" fill="#c0303a" opacity="0.35"/>
    <circle r="34" fill="none" stroke="#ff8f8f" stroke-width="4.5"/>
    <line x1="-21" y1="21" x2="21" y2="-21" stroke="#ff8f8f" stroke-width="5.5" stroke-linecap="round"/>
  </g>
  <text x="623" y="330" fill="#ff8f8f" font-family="system-ui, sans-serif" font-size="13" font-weight="700" letter-spacing="1.2" text-anchor="middle">NO KEYBOARD EXIT</text>

  <!-- The repaired path: lanterns out of the trap to the exit -->
  <path d="M320 366 C 390 446, 500 462, 598 446" fill="none" stroke="#9ff0bd" stroke-width="3" stroke-dasharray="9 7" opacity="0.9"/>
  ${lantern(378, 418)}
  ${lantern(470, 446)}
  ${lantern(548, 452)}
  <g transform="translate(598 424)">
    <rect width="26" height="44" rx="4" fill="#10261b" stroke="#9ff0bd" stroke-width="2.5"/>
    <circle cx="20" cy="22" r="2.4" fill="#9ff0bd"/>
  </g>
  <text x="24" y="462" fill="#9ff0bd" font-family="system-ui, sans-serif" font-size="14" font-weight="700">Order placed</text>

  <!-- The wisp on the current tile -->
  <g transform="translate(320 344)">
    <circle r="26" fill="#ffd479" opacity="0.22"/>
    <circle r="10" fill="#fff6e0"/>
    <path d="M0 -17 C7 -9, 7 2, 0 6 C-7 2, -7 -9, 0 -17 Z" fill="#ffd479"/>
  </g>
</svg>`;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  html, body { margin: 0; width: ${WIDTH}px; height: ${HEIGHT}px; }
  body {
    background-color: #0d0912;
    background-image:
      radial-gradient(760px 420px at 8% -10%, rgba(232, 185, 107, 0.16), transparent 62%),
      radial-gradient(620px 380px at 96% 4%, rgba(150, 106, 220, 0.16), transparent 66%),
      repeating-linear-gradient(0deg, rgba(255, 255, 255, 0.012) 0 1px, transparent 1px 4px);
    color: #f6efdf;
    font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
    overflow: hidden;
  }
  .card { position: relative; width: 100%; height: 100%; padding: 54px 64px; display: grid; grid-template-columns: 430px 1fr; gap: 30px; align-items: center; }
  .brand { display: flex; align-items: center; gap: 14px; }
  .brand svg { width: 52px; height: 52px; filter: drop-shadow(0 0 14px rgba(255, 212, 121, 0.55)); }
  .brand h1 { margin: 0; font-family: 'Iowan Old Style', Palatino, Georgia, serif; font-size: 60px; letter-spacing: 1.5px; }
  .tagline { margin: 14px 0 30px; font-family: 'Iowan Old Style', Palatino, Georgia, serif; font-style: italic; font-size: 28px; line-height: 1.32; color: #f6efdf; max-width: 440px; }
  .pitch { margin: 0 0 26px; font-size: 19px; line-height: 1.5; color: #cfc3ae; max-width: 430px; }
  .chip { display: inline-flex; align-items: center; gap: 10px; padding: 9px 16px; border: 1px solid #7a6a97; border-left: 5px solid #e8b96b; border-radius: 6px; background: #171021; color: #cfc3ae; font-size: 15px; }
  .chip::before { content: ''; width: 10px; height: 10px; background: #e8b96b; clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%); }
  .art { position: relative; }
  .art svg { display: block; width: 100%; height: auto; }
  .art::before { content: ''; position: absolute; inset: -14px; border: 1px solid rgba(232, 185, 107, 0.28); border-radius: 22px; }
  .rule { position: absolute; left: 64px; right: 64px; bottom: 34px; height: 1px; background: linear-gradient(90deg, transparent, rgba(232, 185, 107, 0.45) 18%, rgba(232, 185, 107, 0.45) 82%, transparent); }
</style>
</head>
<body>
  <main class="card">
    <section class="brand-text">
      <div class="brand">${WISP}<h1>TabQuest</h1></div>
      <p class="tagline">Find where keyboard users get lost — before they do</p>
      <p class="pitch">A bounded keyboard audit that maps focus into a haunted maze and names the exact step where a real task gets stuck.</p>
      <p class="chip">Bounded keyboard audit — not a WCAG certification</p>
    </section>
    <section class="art">${mazeArt}</section>
  </main>
  <div class="rule"></div>
</body>
</html>`;

async function main() {
  const workdir = mkdtempSync(join(tmpdir(), 'tabquest-og-'));
  const raw = join(workdir, 'og-2x.png');
  mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: raw });
    execFileSync('ffmpeg', [
      '-y',
      '-loglevel',
      'error',
      '-i',
      raw,
      '-vf',
      `scale=${WIDTH}:${HEIGHT}:flags=lanczos`,
      '-frames:v',
      '1',
      OUT_FILE,
    ]);
    console.log(`wrote: ${OUT_FILE} (${WIDTH}x${HEIGHT})`);
  } finally {
    await browser.close().catch(() => undefined);
    rmSync(workdir, { recursive: true, force: true });
  }
}

await main();
