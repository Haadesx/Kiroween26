#!/usr/bin/env node
/**
 * Cuts the real-world segment from the rw*.webm shots: title cards and lower-third captions are
 * rendered on the TabQuest site itself (so they use its own self-hosted faces and colours), laid
 * over the clips with ffmpeg, and concatenated into real-world-segment.mp4. Silent, 1920x1080, 30 fps.
 *
 * Needs the site served (see record.mjs). Every caption only restates what the shot's assertions in
 * record.mjs checked.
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

const STYLE = `
  html, body { margin: 0; width: ${W}px; height: ${H}px; background: transparent !important; overflow: hidden; }
  body > * { display: none !important; }
  #edit-frame { display: block !important; position: fixed; inset: 0; }
  .card { position: absolute; inset: 0; display: grid; place-content: center; gap: 28px; text-align: center;
    background: radial-gradient(ellipse at 50% 38%, #2b2620 0%, #14120f 70%); color: #f4f0e6; }
  .eyebrow { font: 700 26px/1 var(--font-mono, Menlo, monospace); letter-spacing: .18em; text-transform: uppercase; color: #ffcb5c; }
  .title { font: 400 92px/1.05 var(--font-display, Georgia, serif); max-width: 1500px; }
  .sub { font: 400 34px/1.35 Georgia, serif; color: #d9d2c3; max-width: 1400px; margin: 0 auto; }
  .cap { position: absolute; left: 0; right: 0; bottom: 0; padding: 30px 80px 38px;
    background: linear-gradient(to top, rgba(20,18,15,.94) 70%, rgba(20,18,15,0)); color: #f4f0e6;
    font: 400 40px/1.3 Georgia, serif; }
  .cap b { font: 700 24px/1 var(--font-mono, Menlo, monospace); letter-spacing: .16em; text-transform: uppercase; color: #ffcb5c; display: block; margin-bottom: 12px; }
  .cap kbd { font: 700 32px/1 var(--font-mono, Menlo, monospace); border: 2px solid #ffcb5c; border-radius: 6px; padding: 2px 10px; }
`;

const cards = {
  open: `<div class="card"><div class="eyebrow">A real-life test</div>
    <div class="title">Monaco Editor 0.52.2</div>
    <div class="sub">The code editor inside VS Code, loaded exactly as published, default settings.</div></div>`,
  tq: `<div class="card"><div class="eyebrow">TabQuest</div>
    <div class="title">We pointed TabQuest at the same page</div>
    <div class="sub">It pressed Tab, Shift+Tab, Enter, Space and Escape from every place focus landed, within set limits.</div></div>`,
  close: `<div class="card"><div class="eyebrow">Not just Monaco</div>
    <div class="title">Ace and CodeMirror 5 trap Tab too</div>
    <div class="sub">And the tingle.js modal drops focus on the page when it closes. Each one replays in TabQuest, and Show fix replays the fixed version.</div></div>`,
};

const captions = {
  rw1: `<div class="cap"><b>A keyboard user</b>Two <kbd>Tab</kbd>s reach the editor. After that <kbd>Tab</kbd> only indents, and <kbd>Shift+Tab</kbd> and <kbd>Escape</kbd> don't get out.</div>`,
  rw2: `<div class="cap"><b>TabQuest's verdict</b>Keyboard trap in “Editor content”: none of the five keys leads back to the page or the goal.</div>`,
  rw3: `<div class="cap"><b>Show fix</b>Same version with Monaco's own Tab-moves-focus mode on. TabQuest runs it again: the trap is gone.</div>`,
  rw4: `<div class="cap"><b>The fixed page</b><kbd>Tab</kbd> now leaves the editor, and <kbd>Enter</kbd> completes the task.</div>`,
};

// [kind, name, card seconds | clip trim start, caption, clip max seconds]. SHORT=1 cuts the ~33 s
// version for the main video (Shot 5b in docs/VIDEO_SCRIPT.md); the default is the full 48 s segment.
const SHORT = process.env.SHORT === '1';
const FILE = SHORT ? 'real-world-shot-5b.mp4' : 'real-world-segment.mp4';
const timeline = SHORT
  ? [
      ['card', 'open', 2.5],
      ['clip', 'rw1-monaco-stuck', 0.6, 'rw1', 9.5],
      ['clip', 'rw2-tabquest-finds-it', 1.6, 'rw2', 6.5],
      ['clip', 'rw3-show-fix', 1.6, 'rw3', 5],
      ['clip', 'rw4-monaco-fixed', 0.6, 'rw4', 6],
      ['card', 'close', 3.5],
    ]
  : [
      ['card', 'open', 3.5],
      ['clip', 'rw1-monaco-stuck', 0.6, 'rw1'],
      ['card', 'tq', 3.5],
      ['clip', 'rw2-tabquest-finds-it', 1.6, 'rw2'],
      ['clip', 'rw3-show-fix', 1.6, 'rw3'],
      ['clip', 'rw4-monaco-fixed', 0.6, 'rw4'],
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
for (const [name, html] of Object.entries(cards)) await render(html, `card-${name}.png`, false);
for (const [name, html] of Object.entries(captions)) await render(html, `cap-${name}.png`, true);
await browser.close();

const ff = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args]);
const enc = ['-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-r', '30', '-an'];
const parts = [];
timeline.forEach(([kind, name, value, cap, max], index) => {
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
      join(TMP, `cap-${cap}.png`),
      '-filter_complex',
      `[0:v]scale=${W}:${H},fps=30[v];[v][1:v]overlay=0:0`,
      ...enc,
      part,
    ]);
  }
  parts.push(part);
});
writeFileSync(join(TMP, 'list.txt'), parts.map((p) => `file '${p}'`).join('\n'));
ff(['-f', 'concat', '-safe', '0', '-i', join(TMP, 'list.txt'), '-c', 'copy', join(OUT, FILE)]);
console.log(`wrote ${join(OUT, FILE)}`);
