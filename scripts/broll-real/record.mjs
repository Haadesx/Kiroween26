#!/usr/bin/env node
/**
 * Real-world segment b-roll (G-87): Monaco Editor 0.52.2, the editor inside VS Code, as published.
 * Same rules as broll-v4: Playwright Chromium, 1920x1080, keyboard only, silent, and every shot asserts
 * what it claims and aborts instead of shipping a clip that shows something else.
 *
 * Needs the full site built and served (it publishes examples/real-world under /fixtures/real-world/):
 *   BASE=/ node scripts/build-site.mjs && (cd apps/web && vite preview --port 47410)
 *   node record.mjs            # all shots;  node record.mjs rw1 rw3   # a subset
 *
 * The only thing added to a page is a keycap in the corner showing the key just pressed, so a viewer
 * can follow the keyboard; it is pointer-events: none and never takes focus.
 */
import { chromium } from '@playwright/test';
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const SITE = process.env.SITE ?? 'http://127.0.0.1:47410/';
const OUT = import.meta.dirname;
const VIDEO_DIR = join(OUT, '.raw');
const VIEWPORT = { width: 1920, height: 1080 };
const GAP = 650;
const wait = (ms) => delay(ms);

function check(ok, label) {
  if (!ok) throw new Error(`assertion failed: ${label}`);
  console.log(`  ✓ ${label}`);
}

const KEYCAP = `(() => {
  const cap = document.createElement('div');
  cap.id = 'broll-keycap';
  cap.setAttribute('aria-hidden', 'true');
  cap.style.cssText = 'position:fixed;right:40px;bottom:40px;z-index:2147483647;pointer-events:none;'
    + 'font:700 34px/1 ui-monospace,Menlo,monospace;color:#fff;background:#1d1b18;border:3px solid #ffcb5c;'
    + 'border-radius:10px;padding:16px 24px;box-shadow:0 10px 30px rgba(0,0,0,.45);opacity:0;transition:opacity .15s';
  document.documentElement.appendChild(cap);
  let count = 0, last = '', timer;
  addEventListener('keydown', (event) => {
    const name = (event.shiftKey && event.key === 'Tab' ? 'Shift+Tab' : event.key === ' ' ? 'Space' : event.key);
    if (name === 'Shift') return;
    count = name === last ? count + 1 : 1; last = name;
    cap.textContent = count > 1 ? name + '  ×' + count : name;
    cap.style.opacity = '1';
    clearTimeout(timer); timer = setTimeout(() => (cap.style.opacity = '0'), 1400);
  }, true);
})()`;

async function record(name, url, run, { keycap = true, zoom = 1 } = {}) {
  console.log(name);
  rmSync(VIDEO_DIR, { recursive: true, force: true });
  mkdirSync(VIDEO_DIR, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    recordVideo: { dir: VIDEO_DIR, size: VIEWPORT },
    reducedMotion: 'no-preference',
  });
  if (keycap) await context.addInitScript(KEYCAP);
  // The real-library pages are small; CSS zoom makes them legible at 1920x1080 without resampling.
  if (zoom !== 1) {
    await context.addInitScript(
      `document.addEventListener('DOMContentLoaded', () => { document.body.style.zoom = '${zoom}'; });`,
    );
  }
  const page = await context.newPage();
  try {
    await page.goto(url, { waitUntil: 'networkidle' });
    await run(page);
  } finally {
    await context.close();
    await browser.close();
  }
  const [file] = readdirSync(VIDEO_DIR).filter((f) => f.endsWith('.webm'));
  renameSync(join(VIDEO_DIR, file), join(OUT, `${name}.webm`));
  rmSync(VIDEO_DIR, { recursive: true, force: true });
}

const press = async (page, key, times = 1) => {
  for (let i = 0; i < times; i += 1) {
    await page.keyboard.press(key);
    await wait(GAP);
  }
};
const inEditor = (page) => page.evaluate(() => !!document.activeElement?.closest('.monaco-editor'));

const shots = {
  // The bug on the real page: Tab enters the editor and never leaves; Shift+Tab and Escape do not help.
  async rw1() {
    await record(
      'rw1-monaco-stuck',
      `${SITE}fixtures/real-world/monaco-tab-trapping/before.html`,
      async (page) => {
        await page.waitForSelector('.monaco-editor');
        await wait(1200);
        await press(page, 'Tab', 2);
        check(await inEditor(page), 'two Tabs put focus in the Monaco editor');
        await press(page, 'Tab', 4);
        check(await inEditor(page), 'four more Tabs leave focus in the editor (they indent instead)');
        await press(page, 'Shift+Tab', 2);
        await press(page, 'Escape', 2);
        await press(page, 'Tab', 2);
        check(await inEditor(page), 'Shift+Tab, Escape and Tab again: still in the editor');
        check(!(await page.getByText('Terms accepted').isVisible()), "the goal 'Terms accepted' was never reached");
        await wait(1800);
      },
      { zoom: 2.2 },
    );
  },

  // TabQuest's verdict on the recording of that same page. Not the replay: Monaco's recorded steps are
  // the route that completes by going backwards around the editor, so the wisp never enters the trap.
  // The proof is the ghost on 'Editor content' in the maze and the findings card that names the trap.
  async rw2() {
    await record(
      'rw2-tabquest-finds-it',
      SITE,
      async (page) => {
        await page.waitForSelector('svg[data-testid="maze-svg"]');
        await press(page, 'Shift');
        await wait(700);
        await page.locator('#task-select').selectOption('monaco-tab-trapping');
        await page.evaluate(() => document.querySelector('.task-picker')?.scrollIntoView({ block: 'start' }));
        check(
          /Editor content/.test(await page.getByTestId('maze-svg').textContent()),
          "the maze draws the 'Editor content' control",
        );
        await wait(3500);
        const findings = page.getByTestId('findings');
        check(/Keyboard trap/i.test(await findings.innerText()), 'findings name a keyboard trap');
        check(/Editor content/.test(await findings.innerText()), "the trap names 'Editor content'");
        await page.evaluate(() =>
          document.querySelector('[data-testid="findings"]')?.scrollIntoView({ block: 'center' }),
        );
        await wait(5000);
      },
      { zoom: 1.35 },
    );
  },

  // Show fix: the same library with its documented Tab-moves-focus mode; the trap card is gone.
  async rw3() {
    await record(
      'rw3-show-fix',
      SITE,
      async (page) => {
        await page.waitForSelector('svg[data-testid="maze-svg"]');
        await press(page, 'Shift');
        await wait(700);
        await page.locator('#task-select').selectOption('monaco-tab-trapping');
        await page.evaluate(() =>
          document.querySelector('[data-testid="findings"]')?.scrollIntoView({ block: 'center' }),
        );
        await wait(1500);
        await page.getByRole('button', { name: 'Show fix' }).focus({ preventScroll: true });
        await press(page, 'Enter');
        check(
          (await page.locator('#task-select').inputValue()) === 'monaco-tab-trapping-fixed',
          'Show fix loads the fixed run',
        );
        await page.evaluate(() =>
          document.querySelector('[data-testid="findings"]')?.scrollIntoView({ block: 'center' }),
        );
        const findings = await page.getByTestId('findings').innerText();
        check(/Completed/i.test(findings) && !/Keyboard trap/i.test(findings), 'fixed run: completed, no trap');
        await wait(4500);
      },
      { zoom: 1.35 },
    );
  },

  // The fix on the real page: Tab now leaves the editor and the keyboard user finishes the task.
  async rw4() {
    await record(
      'rw4-monaco-fixed',
      `${SITE}fixtures/real-world/monaco-tab-trapping/after.html`,
      async (page) => {
        await page.waitForSelector('.monaco-editor');
        await wait(1200);
        await press(page, 'Tab', 2);
        check(await inEditor(page), 'two Tabs put focus in the editor');
        await press(page, 'Tab');
        check(!(await inEditor(page)), 'one more Tab leaves the editor');
        await press(page, 'Enter');
        check(await page.getByText('Terms accepted').isVisible(), "Enter reaches the goal: 'Terms accepted'");
        await wait(2200);
      },
      { zoom: 2.2 },
    );
  },
};

const wanted = process.argv.slice(2);
for (const [name, shot] of Object.entries(shots)) {
  if (wanted.length === 0 || wanted.includes(name)) await shot();
}
