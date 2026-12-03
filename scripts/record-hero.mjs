#!/usr/bin/env node
/**
 * Records docs/media/tabquest-hero.gif from the real built app (G-40).
 *
 * There are no synthetic frames: every frame is a Playwright screenshot of the production build,
 * driven with the keyboard exactly as a visitor would drive it (Tab to the control, Enter/Space to
 * press it). The replay runs on its own 900 ms clock, so sampling every 120 ms catches the wisp
 * walking from tile to tile with no interpolation.
 *
 * Usage:
 *   pnpm --filter @tabquest/web build
 *   node scripts/record-hero.mjs            # starts vite preview on 47901 if nothing is listening
 *
 * The GIF opens on the Cursed Checkout maze, summons the replay, follows the wisp into the
 * "Join the Coven" trap and ends on the carved sigil. If a fixed trace is bundled (the
 * Kiro-fixed Cursed Checkout with a `completed` finding), the script presses "Show fix" and
 * holds on the lantern path instead of stopping at the trap; without it the app has nothing to
 * show and the recording stops at the trap rather than filming an empty pane.
 */
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '..');
const WEB = join(ROOT, 'apps/web');
const VITE = join(ROOT, 'node_modules/.bin/vite');
const PORT = 47901;
const BASE_URL = `http://localhost:${PORT}/`;
const OUT_DIR = join(ROOT, 'docs/media');
const OUT_FILE = join(OUT_DIR, 'tabquest-hero.gif');
const FRAME_MS = 120;
const WIDTH = 960;
const FPS = 8;

/** Is the preview answering? An HTTP probe beats a TCP probe: vite binds "localhost" (::1 here). */
async function serverUp() {
  try {
    const response = await globalThis.fetch(BASE_URL, { method: 'HEAD' });
    return response.ok;
  } catch {
    return false;
  }
}

async function waitForServer(timeoutMs = 30_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await serverUp()) return;
    await delay(200);
  }
  throw new Error(`preview server did not answer on ${BASE_URL} within ${timeoutMs} ms`);
}

/**
 * Spawns vite in its own process group so the whole tree (vite plus any esbuild helper) can be
 * stopped with one signal. stdio is ignored on purpose: an inherited pipe would keep this
 * script's stdout open after vite is orphaned.
 */
async function ensurePreview() {
  if (await serverUp()) return null;
  if (!existsSync(join(WEB, 'dist/index.html'))) {
    throw new Error('apps/web/dist is missing: run `pnpm --filter @tabquest/web build` first');
  }
  const child = spawn(VITE, ['preview', '--port', String(PORT), '--strictPort'], {
    cwd: WEB,
    stdio: ['ignore', 'ignore', 'ignore'],
    detached: true,
  });
  try {
    await waitForServer();
  } catch (error) {
    killGroup(child, 'SIGKILL');
    throw error;
  }
  return child;
}

function killGroup(child, signal) {
  try {
    if (child.pid !== undefined) process.kill(-child.pid, signal);
  } catch {
    // The group is already gone: nothing to stop.
  }
}

async function stopServer(child) {
  if (child === null) return;
  killGroup(child, 'SIGTERM');
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (!(await serverUp())) return;
    await delay(100);
  }
  killGroup(child, 'SIGKILL');
}

/** True when the app can render the fixed Cursed Checkout trace; leaves the picker on the trap run. */
async function probeFixedTrace(page) {
  const picker = page.locator('#task-select');
  await picker.selectOption('cursed-checkout-fixed');
  const rendered = await page
    .waitForSelector('svg[data-testid="maze-svg"]', { timeout: 1500 })
    .then(() => true)
    .catch(() => false);
  await picker.selectOption('cursed-checkout');
  await page.waitForSelector('svg[data-testid="maze-svg"]');
  return rendered;
}

async function main() {
  let server = null;
  const workdir = mkdtempSync(join(tmpdir(), 'tabquest-hero-'));
  const frames = join(workdir, 'frames');
  mkdirSync(frames, { recursive: true });

  let browser = null;
  try {
    server = await ensurePreview();
    mkdirSync(OUT_DIR, { recursive: true });
    browser = await chromium.launch();
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
      reducedMotion: 'no-preference',
    });
    const page = await context.newPage();

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForSelector('svg[data-testid="maze-svg"]');

    // Pre-flight, not filmed: ask the app itself whether the fixed trace is bundled by switching
    // the picker to it and looking for a maze, then put the picker back where the story starts.
    const hasFixedTrace = await probeFixedTrace(page);

    // The page plays the cursed replay by itself once the dot-matrix reveal hands over and the maze
    // is on screen (App's autoplay), so the camera rolls on that instead of a Summon press, which
    // would now pause it. Any key ends the reveal; then frame the panes, which starts the replay.
    await page.keyboard.press('Shift');
    await delay(600);
    await page.evaluate(() => {
      // On wide screens .panes is display: contents (the page grid places its children), so it has no
      // box; frame from whichever of the picker and the maze starts higher.
      const tops = ['.task-picker', '.maze-pane']
        .map((selector) => document.querySelector(selector)?.getBoundingClientRect().top)
        .filter((top) => top !== undefined);
      if (tops.length > 0) window.scrollTo({ top: Math.min(...tops) + window.scrollY - 18 });
    });

    const started = Date.now();
    const events = [
      {
        at: 11_000,
        // Focus without scrolling, then press for real: the replay is driven by the keyboard.
        run: async () => {
          if (!hasFixedTrace) return;
          await page.getByRole('button', { name: /^show fix/i }).focus();
          await page.keyboard.press('Enter');
        },
      },
      {
        at: 12_000,
        // The fixed trace loads on step 1 and autoplay is the cursed run's alone: summon it by keyboard
        // so the camera follows the escape route (seven steps on the 900 ms clock).
        run: async () => {
          if (!hasFixedTrace) return;
          await page.getByRole('button', { name: /^summon/i }).focus();
          await page.keyboard.press('Enter');
        },
      },
    ];
    const end = hasFixedTrace ? 19_500 : 11_500;
    let eventIndex = 0;
    let frameIndex = 0;

    while (Date.now() - started < end) {
      const elapsed = Date.now() - started;
      while (eventIndex < events.length && (events[eventIndex]?.at ?? Infinity) <= elapsed) {
        await events[eventIndex]?.run();
        eventIndex += 1;
      }
      await page.screenshot({ path: join(frames, `frame-${String(frameIndex).padStart(5, '0')}.png`), caret: 'hide' });
      frameIndex += 1;
      const next = started + frameIndex * FRAME_MS;
      const wait = next - Date.now();
      if (wait > 0) await delay(wait);
    }

    await browser.close();

    const palette = join(workdir, 'palette.png');
    const scale = `scale=${WIDTH}:-1:flags=lanczos`;
    execFileSync('ffmpeg', [
      '-y',
      '-loglevel',
      'error',
      '-framerate',
      String(FPS),
      '-i',
      join(frames, 'frame-%05d.png'),
      '-vf',
      `${scale},palettegen=stats_mode=diff`,
      palette,
    ]);
    execFileSync('ffmpeg', [
      '-y',
      '-loglevel',
      'error',
      '-framerate',
      String(FPS),
      '-i',
      join(frames, 'frame-%05d.png'),
      '-i',
      palette,
      '-lavfi',
      `${scale}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`,
      '-loop',
      '0',
      OUT_FILE,
    ]);

    const seconds = frameIndex / FPS;
    console.log(`frames: ${readdirSync(frames).length} (${seconds.toFixed(1)} s at ${FPS} fps, ${WIDTH}px wide)`);
    console.log(`wrote: ${OUT_FILE}`);
    if (!hasFixedTrace) {
      console.log(
        'note: no fixed Cursed Checkout trace is bundled, so the recording stops at the trap. ' +
          'Re-run this script once traces/ carries a completed record for cursed-checkout-fixed.',
      );
    }
  } finally {
    await browser?.close().catch(() => undefined);
    await stopServer(server);
    rmSync(workdir, { recursive: true, force: true });
  }
}

await main();
