#!/usr/bin/env node
/**
 * Real-world segment b-roll (G-87): real libraries loaded exactly as published, from
 * examples/real-world/<case>/. Same rules as the main b-roll: Playwright Chromium, 1920x1080, keyboard
 * only, silent, and every shot asserts what it shows and aborts instead of shipping a clip that shows
 * something else.
 *
 * Four shots per library: <lib>1 the bug on the real page, <lib>2 TabQuest's verdict on its recording,
 * <lib>3 Show fix, <lib>4 the fixed real page.
 *
 * Needs the full site built and served (it publishes examples/real-world under /fixtures/real-world/):
 *   BASE=/ node scripts/build-site.mjs && (cd apps/web && vite preview --port 47410)
 *   node scripts/broll-real/record.mjs              # every shot
 *   node scripts/broll-real/record.mjs ace tingle2  # a library, or single shots
 *
 * The only things added to a page are two read-outs in the corners: the key just pressed, and where
 * focus is now (the accessible name of document.activeElement). Both are pointer-events: none and never
 * take focus.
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

const HUD = `(() => {
  // Top page only: the app's page pane frames a real page, which must lay out as it was recorded.
  if (window.top !== window) return;
  const pill = (side) => {
    const el = document.createElement('div');
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = 'position:fixed;bottom:36px;' + side + ':40px;z-index:2147483647;pointer-events:none;'
      + 'font:700 30px/1.2 ui-monospace,Menlo,monospace;color:#fff;background:#1d1b18;border:3px solid #ffcb5c;'
      + 'border-radius:10px;padding:14px 22px;box-shadow:0 10px 30px rgba(0,0,0,.45);max-width:58vw;'
      + 'zoom:1;transition:opacity .15s';
    return el;
  };
  const install = () => {
    const key = pill('right');
    const focus = pill('left');
    focus.id = 'broll-focus';
    key.style.opacity = '0';
    document.documentElement.append(key);
    // The focus read-out is for the real pages; on TabQuest's own page it would only narrate the picker.
    if (!window.__brollNoFocus) document.documentElement.append(focus);
    let count = 0, last = '', timer;
    addEventListener('keydown', (event) => {
      const name = event.shiftKey && event.key === 'Tab' ? 'Shift+Tab' : event.key === ' ' ? 'Space' : event.key;
      if (name === 'Shift') return;
      count = name === last ? count + 1 : 1; last = name;
      key.textContent = count > 1 ? name + '  ×' + count : name;
      key.style.opacity = '1';
      clearTimeout(timer); timer = setTimeout(() => (key.style.opacity = '0'), 1400);
    }, true);
    const role = (el) => ({ A: 'link', BUTTON: 'button', TEXTAREA: 'text box', INPUT: 'field' })[el.tagName]
      || el.getAttribute('role') || el.tagName.toLowerCase();
    setInterval(() => {
      // Retired (retireFocusHud): keep the last text while it fades, never relabel it.
      if (window.__brollFocusRetired) return;
      const el = document.activeElement;
      if (!el || el === document.body || el === document.documentElement) {
        focus.textContent = 'Focus: the page itself (nothing focused)';
        return;
      }
      const label = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\\s+/g, ' ');
      const inside = el.closest('.monaco-editor, .ace_editor, .CodeMirror') ? ', inside the editor' : '';
      focus.textContent = label
        ? 'Focus: “' + (label.length > 34 ? label.slice(0, 33) + '…' : label) + '” ' + role(el) + inside
        : 'Focus: unnamed ' + role(el) + inside;
    }, 120);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();
})()`;

async function record(name, url, run, { zoom = 1, focusHud = true } = {}) {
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
  if (!focusHud) await context.addInitScript('window.__brollNoFocus = true;');
  await context.addInitScript(HUD);
  // The real-library pages are small; CSS zoom makes them legible at 1920x1080 without resampling.
  if (zoom !== 1) {
    await context.addInitScript(
      `if (window.top === window) document.addEventListener('DOMContentLoaded', () => { document.body.style.zoom = '${zoom}'; });`,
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
const active = (page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    return {
      body: !el || el === document.body,
      id: el?.id ?? '',
      tag: el?.tagName ?? '',
    };
  });
const within = (page, selector) => page.evaluate((s) => !!document.activeElement?.closest(s), selector);
// edit.mjs lays its caption band 128 px above the bottom; a two-line caption reaches up to y ≈ 760.
const aboveCaption = async (locator) => {
  const box = await locator.boundingBox();
  if (box !== null) console.log(`    goal bottom at y=${Math.round(box.y + box.height)}`);
  return box !== null && box.y + box.height < 750;
};
// Once the task is done the focus read-out has nothing left to narrate. An in-page link to the
// goal text leaves focus on <body>, which next to the tingle story would read as the same bug.
const retireFocusHud = (page) =>
  page.evaluate(() => {
    window.__brollFocusRetired = true;
    const el = document.getElementById('broll-focus');
    if (el) el.style.opacity = '0';
  });
const real = (slug, side) => `${SITE}fixtures/real-world/${slug}/${side}.html`;

/** TabQuest's verdict on the library's recording: the maze, then the findings card that names the bug. */
async function verdictShot(lib) {
  await record(
    `${lib.key}2-tabquest-finds-it`,
    SITE,
    async (page) => {
      await page.waitForSelector('svg[data-testid="maze-svg"]');
      await press(page, 'Shift');
      await wait(700);
      await page.locator('#task-select').selectOption(lib.task);
      await page.evaluate(() => document.querySelector('.task-picker')?.scrollIntoView({ block: 'start' }));
      if (lib.mazeName) {
        check(lib.mazeName.test(await page.getByTestId('maze-svg').textContent()), `the maze draws ${lib.mazeName}`);
      }
      // The real page beside the maze: the trap is boxed where it sits (no box for a focus loss,
      // which happens after the page changes, so the frame cannot place it).
      // The page pane's screenshot of the real page must have loaded (a 1280px capture).
      const shot = page.locator('[data-testid="page-pane"] img');
      await shot.waitFor();
      await page.waitForFunction(() => document.querySelector('[data-testid="page-pane"] img')?.naturalWidth === 1280);
      await wait(2500);
      const boxes = await page.getByTestId('page-problem').allInnerTexts();
      check(
        lib.key === 'tingle' ? boxes.length === 0 : boxes.includes('KEYBOARD TRAP') || boxes.includes('Keyboard trap'),
        `the page pane boxes: ${boxes.join(', ') || 'nothing'}`,
      );
      await wait(3000);
      const findings = await page.getByTestId('findings').innerText();
      check(lib.verdict.test(findings), `findings report ${lib.verdict}`);
      await page.evaluate(() =>
        document.querySelector('[data-testid="findings"]')?.scrollIntoView({ block: 'center' }),
      );
      await wait(5000);
    },
    { zoom: 1.35, focusHud: false },
  );
}

/** Show fix: the library's fixed run, where the finding is gone and the task completes. */
async function fixShot(lib) {
  await record(
    `${lib.key}3-show-fix`,
    SITE,
    async (page) => {
      await page.waitForSelector('svg[data-testid="maze-svg"]');
      await press(page, 'Shift');
      await wait(700);
      await page.locator('#task-select').selectOption(lib.task);
      await page.evaluate(() =>
        document.querySelector('[data-testid="findings"]')?.scrollIntoView({ block: 'center' }),
      );
      await wait(1500);
      await page.getByRole('button', { name: 'Show fix' }).focus({ preventScroll: true });
      await press(page, 'Enter');
      check((await page.locator('#task-select').inputValue()) === `${lib.task}-fixed`, 'Show fix loads the fixed run');
      // The Findings card changes in place, inside the short cut's window (edit.mjs); the fixed page
      // itself is shot 4. Its page pane must not box a problem either.
      check((await page.getByTestId('page-problem').count()) === 0, 'the fixed page has no problem boxed');
      await page.evaluate(() =>
        document.querySelector('[data-testid="findings"]')?.scrollIntoView({ block: 'center' }),
      );
      const findings = await page.getByTestId('findings').innerText();
      check(/Completed/i.test(findings) && !lib.verdict.test(findings), `fixed run: completed, no ${lib.verdict}`);
      await wait(4500);
    },
    { zoom: 1.35, focusHud: false },
  );
}

const LIBRARIES = {
  monaco: {
    key: 'monaco',
    task: 'monaco-tab-trapping',
    // At 2.2 'Terms accepted' falls under the caption band.
    zoom: 1.6,
    verdict: /Keyboard trap/i,
    mazeName: /Editor content/,
    // Tab enters the editor and never leaves; Shift+Tab and Escape do not help.
    async stuck(page) {
      await page.waitForSelector('.monaco-editor');
      await wait(1200);
      await press(page, 'Tab', 2);
      check(await within(page, '.monaco-editor'), 'two Tabs put focus in the Monaco editor');
      await press(page, 'Tab', 4);
      check(await within(page, '.monaco-editor'), 'four more Tabs leave focus in the editor (they indent instead)');
      await press(page, 'Shift+Tab', 2);
      await press(page, 'Escape', 2);
      await press(page, 'Tab', 2);
      check(await within(page, '.monaco-editor'), 'Shift+Tab, Escape and Tab again: still in the editor');
      check(!(await page.getByText('Terms accepted').isVisible()), "the goal 'Terms accepted' was never reached");
      await wait(1800);
    },
    // Tab now leaves the editor and the keyboard user finishes the task.
    async fixed(page) {
      await page.waitForSelector('.monaco-editor');
      await wait(1200);
      await press(page, 'Tab', 2);
      check(await within(page, '.monaco-editor'), 'two Tabs put focus in the editor');
      await press(page, 'Tab');
      check(!(await within(page, '.monaco-editor')), 'one more Tab leaves the editor');
      // Off before the last key: the goal link leaves focus on <body>, which must not flash up.
      await retireFocusHud(page);
      await press(page, 'Enter');
      check(await page.getByText('Terms accepted').isVisible(), "Enter reaches the goal: 'Terms accepted'");
      check(await aboveCaption(page.getByText('Terms accepted')), 'the goal is on camera, above the caption band');
      await wait(2200);
    },
    slug: 'monaco-tab-trapping',
  },

  ace: {
    key: 'ace',
    task: 'ace-tab-trapping',
    // Ace's editor is taller; at 2.2 the goal link and 'Terms accepted' fall under the caption band.
    zoom: 1.6,
    verdict: /Keyboard trap/i,
    slug: 'ace-tab-trapping',
    // Default Ace: Tab reaches the editor's text input and from then on only indents.
    async stuck(page) {
      await page.waitForSelector('.ace_editor');
      await wait(1200);
      await press(page, 'Tab', 2);
      check(await within(page, '.ace_text-input'), "two Tabs put focus in Ace's text input");
      await press(page, 'Tab', 4);
      check(await within(page, '.ace_text-input'), 'four more Tabs leave focus in the editor (they indent instead)');
      await press(page, 'Shift+Tab', 2);
      await press(page, 'Escape', 2);
      await press(page, 'Tab', 2);
      check(await within(page, '.ace_text-input'), 'Shift+Tab, Escape and Tab again: still in the editor');
      check(!(await page.locator('#terms').isVisible()), "the goal 'Terms accepted' was never reached");
      await wait(1800);
    },
    // enableKeyboardAccessibility: Tab stops on the gutter, then on the content area, then moves on.
    // Enter on the content area starts editing (Tab indents there), and Escape comes back out.
    async fixed(page) {
      await page.waitForSelector('.ace_editor');
      await wait(1200);
      await press(page, 'Tab', 2);
      check(await within(page, '.ace_gutter'), "two Tabs reach the editor's gutter, not the text");
      await press(page, 'Tab');
      check(await within(page, '.ace_scroller'), "the next Tab reaches the editor's content area");
      await press(page, 'Enter');
      check(await within(page, '.ace_text-input'), 'Enter starts editing');
      await press(page, 'Tab');
      check(await within(page, '.ace_text-input'), 'while editing, Tab still indents');
      await press(page, 'Escape');
      check(await within(page, '.ace_scroller'), 'Escape comes back out to the content area');
      await press(page, 'Tab');
      check(!(await within(page, '.ace_editor')), 'Tab leaves the editor');
      // Off before the last key: the goal link leaves focus on <body>, which must not flash up.
      await retireFocusHud(page);
      await press(page, 'Enter');
      check(await page.locator('#terms').isVisible(), "Enter reaches the goal: 'Terms accepted'");
      check(await aboveCaption(page.locator('#terms')), 'the goal is on camera, above the caption band');
      await wait(2200);
    },
  },

  tingle: {
    key: 'tingle',
    task: 'tingle-modal-focus-lost',
    verdict: /focus fell back|focus lost/i,
    slug: 'tingle-modal-focus-lost',
    // Default tingle: opening leaves focus behind the overlay, Tab walks hidden page controls before
    // the dialog's close button, and closing drops focus on the page body.
    async stuck(page) {
      await wait(1200);
      await press(page, 'Tab', 2);
      check((await active(page)).id === 'open-notice', "two Tabs reach 'Open the notice'");
      await press(page, 'Enter');
      check(await page.locator('.tingle-modal--visible').isVisible(), 'Enter opens the modal');
      check((await active(page)).id === 'open-notice', 'focus stays on the button behind the overlay');
      await press(page, 'Tab');
      check((await active(page)).id === 'accept', "Tab goes to 'Accept terms', behind the overlay");
      let tabs = 0;
      while (!(await within(page, '.tingle-modal__close')) && tabs < 8) {
        await press(page, 'Tab');
        tabs += 1;
      }
      check(await within(page, '.tingle-modal__close'), `the close button comes only after ${tabs} more Tabs`);
      await press(page, 'Enter');
      check(!(await page.locator('.tingle-modal--visible').isVisible()), 'Enter closes the modal');
      check((await active(page)).body, 'focus is left on the page body');
      await wait(1500);
      // Chromium spends the first Tab on the page itself, then starts again from the first control.
      let presses = 0;
      while ((await active(page)).body && presses < 3) {
        await press(page, 'Tab');
        presses += 1;
      }
      check(
        (await page.evaluate(() => document.activeElement?.textContent?.trim())) === 'Read about the update',
        `after ${presses} Tabs focus is back at the first control on the page, 'Read about the update'`,
      );
      await wait(1800);
    },
    // Focus moved in and handed back through tingle's documented onOpen/onClose callbacks (page code).
    async fixed(page) {
      await wait(1200);
      await press(page, 'Tab', 2);
      check((await active(page)).id === 'open-notice', "two Tabs reach 'Open the notice'");
      await press(page, 'Enter');
      check(await within(page, '.tingle-modal__close'), "opening moves focus to the dialog's close button");
      await press(page, 'Enter');
      check((await active(page)).id === 'open-notice', "closing hands focus back to 'Open the notice'");
      await press(page, 'Tab');
      check((await active(page)).id === 'accept', "the next Tab goes on to 'Accept terms'");
      // Off before the last key: the goal link leaves focus on <body>, which must not flash up.
      await retireFocusHud(page);
      await press(page, 'Enter');
      check(await page.getByText('Terms accepted').isVisible(), "Enter reaches the goal: 'Terms accepted'");
      check(await aboveCaption(page.getByText('Terms accepted')), 'the goal is on camera, above the caption band');
      await wait(2200);
    },
  },
};

const shots = {};
for (const lib of Object.values(LIBRARIES)) {
  shots[`${lib.key}1`] = () =>
    record(`${lib.key}1-stuck`, real(lib.slug, 'before'), lib.stuck, { zoom: lib.zoom ?? 2.2 });
  shots[`${lib.key}2`] = () => verdictShot(lib);
  shots[`${lib.key}3`] = () => fixShot(lib);
  shots[`${lib.key}4`] = () =>
    record(`${lib.key}4-fixed`, real(lib.slug, 'after'), lib.fixed, { zoom: lib.zoom ?? 2.2 });
}

const wanted = process.argv.slice(2);
for (const [name, shot] of Object.entries(shots)) {
  if (wanted.length === 0 || wanted.some((w) => name === w || (name.startsWith(w) && /^[a-z]+$/.test(w)))) await shot();
}
