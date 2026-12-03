#!/usr/bin/env node
/**
 * Cuts a real-world segment from one library's four shots (record.mjs): title cards and lower-third
 * captions are rendered on the TabQuest site itself (so they use its own self-hosted faces and
 * colours), laid over the clips with ffmpeg, and concatenated. Silent, 1920x1080, 30 fps.
 *
 *   LIB=monaco node scripts/broll-real/edit.mjs            # real-world-monaco-segment.mp4 (full)
 *   LIB=ace SHORT=1 node scripts/broll-real/edit.mjs       # real-world-ace-short.mp4 (main-video cut)
 *
 * Needs the site served (see record.mjs). Every caption only restates what that shot's assertions in
 * record.mjs checked. Shots 2 and 3 load TabQuest's bundled recordings; nothing is re-run on camera.
 */
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SITE = process.env.SITE ?? 'http://127.0.0.1:47410/';
const OUT = import.meta.dirname;
const TMP = join(OUT, '.edit');
const W = 1920;
const H = 1080;
const LIB = process.env.LIB ?? 'monaco';
const SHORT = process.env.SHORT === '1';
const FILE = `real-world-${LIB}-${SHORT ? 'short' : 'segment'}.mp4`;

const STYLE = `
  html, body { margin: 0; width: ${W}px; height: ${H}px; background: transparent !important; overflow: hidden; }
  body > * { display: none !important; }
  #edit-frame { display: block !important; position: fixed; inset: 0; }
  .card { position: absolute; inset: 0; display: grid; place-content: center; gap: 28px; text-align: center;
    background: radial-gradient(ellipse at 50% 38%, #2b2620 0%, #14120f 70%); color: #f4f0e6; }
  .eyebrow { font: 700 26px/1 var(--font-mono, Menlo, monospace); letter-spacing: .18em; text-transform: uppercase; color: #ffcb5c; }
  .title { font: 400 92px/1.05 var(--font-display, Georgia, serif); max-width: 1500px; }
  .sub { font: 400 34px/1.35 Georgia, serif; color: #d9d2c3; max-width: 1400px; margin: 0 auto; }
  /* Sits above the recorder's key and focus read-outs (bottom corners), which stay visible below it. */
  .cap { position: absolute; left: 0; right: 0; bottom: 128px; padding: 24px 80px 28px;
    background: rgba(20,18,15,.92); color: #f4f0e6;
    font: 400 40px/1.3 Georgia, serif; }
  .cap b { font: 700 24px/1 var(--font-mono, Menlo, monospace); letter-spacing: .16em; text-transform: uppercase; color: #ffcb5c; display: block; margin-bottom: 12px; }
  .cap kbd { font: 700 32px/1 var(--font-mono, Menlo, monospace); border: 2px solid #ffcb5c; border-radius: 6px; padding: 2px 10px; }
`;

const card = (eyebrow, title, sub) =>
  `<div class="card"><div class="eyebrow">${eyebrow}</div><div class="title">${title}</div><div class="sub">${sub}</div></div>`;
const cap = (label, text) => `<div class="cap"><b>${label}</b>${text}</div>`;
const k = (key) => `<kbd>${key}</kbd>`;

const TQ = card(
  'TabQuest',
  'We pointed TabQuest at the same page',
  'It pressed Tab, Shift+Tab, Enter, Space and Escape from every place focus landed, within set limits.',
);

const LIBRARIES = {
  monaco: {
    open: card(
      'A real-life test',
      'Monaco Editor 0.52.2',
      'The code editor inside VS Code, loaded exactly as published, default settings.',
    ),
    close: card(
      'Not just Monaco',
      'Ace and CodeMirror 5 trap Tab too',
      'And the tingle.js modal drops focus on the page when it closes. Each one replays in TabQuest, and Show fix replays the fixed version.',
    ),
    caps: [
      cap(
        'A keyboard user',
        `Two ${k('Tab')}s reach the editor. After that ${k('Tab')} only indents, and ${k('Shift+Tab')} and ${k('Escape')} don't get out.`,
      ),
      cap(
        "TabQuest's verdict",
        'Keyboard trap in “Editor content”: none of the five keys leads back to the page or the goal.',
      ),
      cap(
        'Show fix',
        "TabQuest's recording of the same version with Monaco's own Tab-moves-focus mode on: the trap is gone.",
      ),
      cap('The fixed page', `${k('Tab')} now leaves the editor, and ${k('Enter')} completes the task.`),
    ],
  },
  ace: {
    open: card(
      'A real-life test',
      'Ace editor 1.32.7',
      'The code editor behind Cloud9 and many config pages, loaded exactly as published, default settings.',
    ),
    close: card(
      'Not just Ace',
      'Monaco and CodeMirror 5 trap Tab too',
      'And the tingle.js modal drops focus on the page when it closes. Each one replays in TabQuest, and Show fix replays the fixed version.',
    ),
    caps: [
      cap(
        'A keyboard user',
        `Two ${k('Tab')}s reach the editor. After that ${k('Tab')} only indents, and ${k('Shift+Tab')} and ${k('Escape')} don't get out.`,
      ),
      cap(
        "TabQuest's verdict",
        "Keyboard trap in the editor's text box: none of the five keys leads back to the page or the goal.",
      ),
      cap(
        'Show fix',
        "TabQuest's recording of the same version with Ace's own keyboard-accessibility mode on: the trap is gone.",
      ),
      cap(
        'The fixed page',
        `${k('Tab')} now stops on the editor and moves on. ${k('Enter')} starts editing, ${k('Escape')} comes back out, and ${k('Tab')} goes on to finish the task.`,
      ),
    ],
  },
  tingle: {
    open: card(
      'A real-life test',
      'tingle.js 0.16.0 modal',
      'A popup library for notices and dialogs, loaded exactly as published, default settings.',
    ),
    close: card(
      'Not just tingle.js',
      'Monaco, Ace and CodeMirror 5 trap Tab',
      'Each one replays in TabQuest, and Show fix replays the fixed version.',
    ),
    caps: [
      cap(
        'A keyboard user',
        `The notice opens, but focus stays behind it, and ${k('Tab')} walks the hidden page first. Closing it drops focus on the page, so ${k('Tab')} starts over at the top.`,
      ),
      cap("TabQuest's verdict", 'Focus lost: after the page changed, focus fell back to the page body.'),
      cap(
        'Show fix',
        "TabQuest's recording of the same version with focus handled in tingle's documented callbacks (page code): no focus lost.",
      ),
      cap(
        'The fixed page',
        `Opening moves focus to the close button. Closing hands it back, and ${k('Tab')} goes on to finish the task.`,
      ),
    ],
  },
};

const lib = LIBRARIES[LIB];
if (!lib) throw new Error(`unknown LIB '${LIB}'; one of ${Object.keys(LIBRARIES).join(', ')}`);
const clips = ['1-stuck', '2-tabquest-finds-it', '3-show-fix', '4-fixed'].map((s) => `${LIB}${s}`);

// [kind, card | clip, card seconds | clip trim start, caption index, clip max seconds]
const timeline = SHORT
  ? [
      ['card', 'open', 2.5],
      ['clip', clips[0], 0.6, 0, LIB === 'tingle' ? 12 : 9.5],
      ['clip', clips[1], 1.6, 1, 6.5],
      ['clip', clips[2], 1.6, 2, 5],
      ['clip', clips[3], 0.6, 3, LIB === 'ace' ? 8 : 6],
      ['card', 'close', 3.5],
    ]
  : [
      ['card', 'open', 3.5],
      ['clip', clips[0], 0.6, 0],
      ['card', 'tq', 3.5],
      ['clip', clips[1], 1.6, 1],
      ['clip', clips[2], 1.6, 2],
      ['clip', clips[3], 0.6, 3],
      ['card', 'close', 5],
    ];

rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.goto(SITE, { waitUntil: 'networkidle' });
await page.addStyleTag({ content: STYLE });
await page.evaluate(() => {
  const frame = document.createElement('div');
  frame.id = 'edit-frame';
  document.body.appendChild(frame);
});
const render = async (html, file, transparent) => {
  await page.evaluate((markup) => (document.getElementById('edit-frame').innerHTML = markup), html);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(TMP, file), omitBackground: transparent });
};
await render(lib.open, 'card-open.png', false);
await render(TQ, 'card-tq.png', false);
await render(lib.close, 'card-close.png', false);
for (const [index, html] of lib.caps.entries()) await render(html, `cap-${index}.png`, true);
await browser.close();

const ff = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args]);
const enc = ['-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-r', '30', '-an'];
const parts = timeline.map(([kind, name, value, capIndex, max], index) => {
  const part = join(TMP, `part-${index}.mp4`);
  if (kind === 'card') {
    ff([
      '-loop',
      '1',
      '-t',
      String(value),
      '-i',
      join(TMP, `card-${name}.png`),
      '-vf',
      `scale=${W}:${H},fps=30`,
      ...enc,
      part,
    ]);
  } else {
    ff([
      '-ss',
      String(value),
      ...(max ? ['-t', String(max)] : []),
      '-i',
      join(OUT, `${name}.webm`),
      '-i',
      join(TMP, `cap-${capIndex}.png`),
      '-filter_complex',
      `[0:v]scale=${W}:${H},fps=30[v];[v][1:v]overlay=0:0`,
      ...enc,
      part,
    ]);
  }
  return part;
});
writeFileSync(join(TMP, 'list.txt'), parts.map((p) => `file '${p}'`).join('\n'));
ff(['-f', 'concat', '-safe', '0', '-i', join(TMP, 'list.txt'), '-c', 'copy', join(OUT, FILE)]);
rmSync(TMP, { recursive: true, force: true });
console.log(`wrote ${join(OUT, FILE)}`);
