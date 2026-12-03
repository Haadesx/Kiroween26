import { expect, test, type Page } from '@playwright/test';
import { composite, contrastRatio, NON_TEXT_MIN, parseColor, type Rgba } from '../src/theme/contrast';
import { gotoApp, highContrast, keyboardActivate } from './helpers';

// ui-contrast Requirement 3 (G-82): every focus ring and every control edge that keyboard focus
// reaches is at least 3:1 (WCAG 1.4.11) against the colour behind it, in both themes. Axe's
// colour-contrast rule (a11y.pw.ts) checks text only; this walk measures the non-text part.

/** Computed colours of one Tab stop, read in the page; the ratios are computed here in Node. */
interface Stop {
  readonly description: string;
  readonly outlineColor: string;
  readonly outlineWidth: number;
  readonly outlineStyle: string;
  readonly outlineOffset: number;
  readonly borderColor: string;
  readonly borderWidth: number;
  readonly borderStyle: string;
  /** Background layers from the element itself up to <html>, nearest first. */
  readonly ownLayers: readonly Layer[];
  /** Background layers from the parent up to <html>: what an outline drawn outside the box sits on. */
  readonly outerLayers: readonly Layer[];
  readonly isControl: boolean;
  /** Border box in viewport CSS pixels, for the rendered-pixel fallback (Requirement 3.5). */
  readonly box: Box;
  /** True when this element was already visited in this walk: the Tab order has wrapped. */
  readonly repeat: boolean;
}

interface Layer {
  readonly color: string;
  readonly image: string;
  readonly tag: string;
}

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const PAGE_WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 };

const grow = (b: Box, by: number): Box => ({ x: b.x - by, y: b.y - by, width: b.width + 2 * by, height: b.height + 2 * by });

/**
 * Requirement 3.6: a screenshot of `clip` that equals the one taken 100 ms before it, within 3 s; null if the pixels
 * never settle. A fade driven by a JavaScript frame loop is not stopped by `animations: 'disabled'`.
 */
async function settledScreenshot(page: Page, clip: Box): Promise<Buffer | null> {
  const shot = () => page.screenshot({ clip, animations: 'disabled', scale: 'css' });
  let previous = await shot();
  for (let tries = 0; tries < 30; tries += 1) {
    await page.waitForTimeout(100);
    const next = await shot();
    if (next.equals(previous)) return next;
    previous = next;
  }
  return null;
}

/**
 * Requirement 3.5: the colours painted in the band between `inner` and `outer` (viewport CSS pixels), with a pixel count
 * each, read from a screenshot with the focused element's outline made transparent. Null when no band pixel is on screen.
 */
async function bandColours(page: Page, outer: Box, inner: Box): Promise<Sample[] | null> {
  const viewport = page.viewportSize() ?? { width: 1280, height: 720 };
  const x0 = Math.max(0, Math.floor(outer.x));
  const y0 = Math.max(0, Math.floor(outer.y));
  const x1 = Math.min(viewport.width, Math.ceil(outer.x + outer.width));
  const y1 = Math.min(viewport.height, Math.ceil(outer.y + outer.height));
  if (x1 <= x0 || y1 <= y0) return null;
  const clip = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
  await page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    el?.style.setProperty('transition', 'none', 'important');
    el?.style.setProperty('outline-color', 'transparent', 'important');
  });
  try {
    const png = await settledScreenshot(page, clip);
    if (png === null) return null;
    const keys = await page.evaluate(
      async ({ data, clip, outer, inner }) => {
        const img = new Image();
        img.src = `data:image/png;base64,${data}`;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx === null) return [];
        ctx.drawImage(img, 0, 0);
        const { data: px } = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const sx = canvas.width / clip.width;
        const sy = canvas.height / clip.height;
        const within = (b: { x: number; y: number; width: number; height: number }, x: number, y: number) =>
          x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height;
        const seen = new Map<string, number>();
        for (let j = 0; j < canvas.height; j += 1) {
          for (let i = 0; i < canvas.width; i += 1) {
            const x = clip.x + (i + 0.5) / sx;
            const y = clip.y + (j + 0.5) / sy;
            if (!within(outer, x, y) || within(inner, x, y)) continue;
            const k = (j * canvas.width + i) * 4;
            const key = `${px[k]},${px[k + 1]},${px[k + 2]}`;
            seen.set(key, (seen.get(key) ?? 0) + 1);
          }
        }
        return [...seen];
      },
      { data: png.toString('base64'), clip, outer, inner },
    );
    if (keys.length === 0) return null;
    return keys.map(([k, n]) => {
      const [r = 0, g = 0, b = 0] = k.split(',').map(Number);
      return { color: { r, g, b, a: 1 }, count: n };
    });
  } finally {
    await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      el?.style.removeProperty('outline-color');
      el?.style.removeProperty('transition');
    });
  }
}

/** A background colour and how many band pixels show it (1 for a solid colour from the chain). */
interface Sample {
  readonly color: Rgba;
  readonly count: number;
}

/** Share of band pixels that may be under 3:1: anti-aliased glyphs and edges the band crosses (Requirement 3.5). */
const BAND_ALLOWANCE = 0.05;

/** The 5th-percentile ratio of `fg` over the band, and the share of band pixels under 3:1. */
function bandRatio(fg: Rgba, samples: readonly Sample[]): { ratio: number; under: number } {
  const rated = samples
    .map((s) => ({ ratio: contrastRatio(composite(fg, s.color), s.color), count: s.count }))
    .sort((a, b) => a.ratio - b.ratio);
  const total = rated.reduce((n, s) => n + s.count, 0);
  const under = rated.filter((s) => s.ratio < NON_TEXT_MIN).reduce((n, s) => n + s.count, 0) / total;
  let seen = 0;
  const p5 = rated.find((s) => (seen += s.count) > total * BAND_ALLOWANCE) ?? rated.at(-1);
  return { ratio: p5?.ratio ?? 0, under };
}

const solid = (c: Rgba | null): Sample[] | null => (c === null ? null : [{ color: c, count: 1 }]);
const share = (under: number, samples: readonly Sample[]): string =>
  samples.length === 1 && samples[0]?.count === 1 ? '' : ` (${(under * 100).toFixed(1)}% of the band's pixels under 3:1)`;

/** Rendered colours behind the ring: the outline's own area. A pixel touching the border box is left out (3.5). */
function ringBand(stop: Stop): { outer: Box; inner: Box } {
  const start = stop.outlineOffset >= 0 ? Math.max(stop.outlineOffset, 1) : stop.outlineOffset;
  return { outer: grow(stop.box, stop.outlineOffset + stop.outlineWidth), inner: grow(stop.box, start) };
}

/**
 * Composite the ancestor background colours from the nearest opaque one down to the element.
 * A layer with a background image cannot be measured from its colour: the result is null.
 */
function effectiveBackground(layers: readonly Layer[]): Rgba | null {
  const stack: Rgba[] = [];
  for (const layer of layers) {
    if (layer.image !== 'none') return null;
    const color = parseColor(layer.color);
    if (color === null) return null;
    if (color.a === 0) continue;
    stack.push(color);
    if (color.a >= 1) break;
  }
  return stack.reduceRight<Rgba>((under, top) => composite(top, under), PAGE_WHITE);
}

function readStop(page: Page): Promise<Stop | null> {
  return page.evaluate((): Stop | null => {
    const el = document.activeElement;
    if (!(el instanceof HTMLElement) || el === document.body || el === document.documentElement) return null;
    // Elements are compared by identity: two links can share a name (the tour and the footer both
    // link Source on GitHub).
    const store = window as unknown as { __contrastSeen?: WeakSet<Element> };
    store.__contrastSeen ??= new WeakSet();
    const repeat = store.__contrastSeen.has(el);
    store.__contrastSeen.add(el);
    const layersFrom = (start: Element | null): Layer[] => {
      const out: Layer[] = [];
      for (let node = start; node !== null; node = node.parentElement) {
        const s = getComputedStyle(node);
        out.push({ color: s.backgroundColor, image: s.backgroundImage, tag: node.tagName.toLowerCase() });
      }
      return out;
    };
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const tag = el.tagName.toLowerCase();
    const name = (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 50);
    return {
      description: tag + (el.id === '' ? '' : '#' + el.id) + ' "' + name + '"',
      outlineColor: style.outlineColor,
      outlineWidth: Number.parseFloat(style.outlineWidth) || 0,
      outlineStyle: style.outlineStyle,
      outlineOffset: Number.parseFloat(style.outlineOffset) || 0,
      borderColor: style.borderTopColor,
      borderWidth: Number.parseFloat(style.borderTopWidth) || 0,
      borderStyle: style.borderTopStyle,
      box: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      ownLayers: layersFrom(el),
      outerLayers: layersFrom(el.parentElement),
      isControl: tag === 'button' || tag === 'select',
      repeat,
    };
  });
}

/** The focus-ring failure of one stop, or null when its ring passes (Requirements 3.1, 3.3, 3.5). */
async function checkRing(page: Page, stop: Stop): Promise<string | null> {
  if (stop.outlineStyle === 'none' || stop.outlineWidth <= 0) {
    return `${stop.description}: no outline to measure (outline-style ${stop.outlineStyle}, width ${stop.outlineWidth}px)`;
  }
  // An outline with a negative offset is drawn inside the box, on the element's own background. A chain that
  // reaches a background image is measured from the rendered pixels instead (Requirement 3.5).
  const chain = effectiveBackground(stop.outlineOffset < 0 ? stop.ownLayers : stop.outerLayers);
  const band = ringBand(stop);
  const background = solid(chain) ?? (await bandColours(page, band.outer, band.inner));
  const ring = parseColor(stop.outlineColor);
  if (ring === null || background === null) {
    return `${stop.description}: focus ring not measurable (colour ${stop.outlineColor}, background colour unknown or its pixels did not settle)`;
  }
  const { ratio, under } = bandRatio(ring, background);
  if (under <= BAND_ALLOWANCE) return null;
  return `${stop.description}: focus ring ${stop.outlineColor} is ${ratio.toFixed(2)}:1 against its background${share(under, background)}`;
}

/** The control-edge failure of one stop, or null when it passes or is not a bordered control (3.2, 3.3, 3.5). */
async function checkEdge(page: Page, stop: Stop): Promise<string | null> {
  if (!stop.isControl || stop.borderStyle === 'none' || stop.borderWidth <= 0) return null;
  const edge = parseColor(stop.borderColor);
  const around =
    solid(effectiveBackground(stop.outerLayers)) ?? (await bandColours(page, grow(stop.box, 3), grow(stop.box, 1)));
  if (edge === null || around === null) {
    return `${stop.description}: control edge not measurable (colour ${stop.borderColor})`;
  }
  const { ratio, under } = bandRatio(edge, around);
  if (under <= BAND_ALLOWANCE) return null;
  return `${stop.description}: control edge ${stop.borderColor} is ${ratio.toFixed(2)}:1 against the background around it${share(under, around)}`;
}

/** One failure line per measurement under 3:1 or not measurable; empty when the stop passes. */
async function checkStop(page: Page, stop: Stop): Promise<string[]> {
  const ring = await checkRing(page, stop);
  const edge = await checkEdge(page, stop);
  return [ring, edge].filter((f): f is string => f !== null);
}

/** Tab through the whole page once, starting from the top, and check every stop. */
async function walk(page: Page): Promise<{ stops: string[]; failures: string[] }> {
  // The theme toggle keeps focus after it is pressed, so a walk from there would skip the skip
  // link and the toggle. A click on the page's top-left corner (body, nothing focusable) moves
  // the sequential focus starting point back to the top without focusing anything.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.click(1, 1);
  const failures: string[] = [];
  const stops: string[] = [];
  for (let i = 0; i < 80; i += 1) {
    await page.keyboard.press('Tab');
    const stop = await readStop(page);
    if (stop === null || stop.repeat) break;
    stops.push(stop.description);
    failures.push(...(await checkStop(page, stop)));
  }
  return { stops, failures };
}

/** Guards against a walk that measured nothing: it must run from the skip link to the footer. */
function expectWholePage(stops: readonly string[]): void {
  expect(stops[0], 'the walk should start at the skip link').toMatch(/^a "Skip to main content"/);
  expect(
    stops.some((s) => s.startsWith('a "Kiro log"')),
    `the walk should reach the footer:\n${stops.join('\n')}`,
  ).toBe(true);
  expect(stops.length, 'the walk should reach the page controls').toBeGreaterThanOrEqual(15);
}

test('contrast: every focus ring and control edge is at least 3:1 in the default theme', async ({ page }) => {
  await gotoApp(page);
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'high-contrast');
  const { stops, failures } = await walk(page);
  expectWholePage(stops);
  expect(failures, `Non-text contrast under 3:1 (default theme):\n${failures.join('\n')}`).toEqual([]);
});

test('contrast: every focus ring and control edge is at least 3:1 in the high-contrast theme', async ({ page }) => {
  await gotoApp(page);
  await keyboardActivate(page, highContrast(page));
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'high-contrast');
  const { stops, failures } = await walk(page);
  expectWholePage(stops);
  expect(failures, `Non-text contrast under 3:1 (high contrast):\n${failures.join('\n')}`).toEqual([]);
});

// Property 8b (Requirement 3.5): the pixel fallback measures what is painted, and the lowest ratio decides.
const BROWN = '#8a4f00';
async function fixtureStop(page: Page, background: string, ring: string, border: string, dot = ''): Promise<string[]> {
  await page.setContent(`<!doctype html><html><body style="margin:0;background:#fff">
    <div style="position:relative;padding:16px;width:400px;background:${background}">${dot}
      <button style="display:block;width:100%;height:40px;font:16px sans-serif;background:#fff;color:#000;
        border:2px solid ${border};outline:2px solid ${ring};outline-offset:2px">Fixture</button>
    </div></body></html>`);
  await page.focus('button');
  const stop = await readStop(page);
  expect(stop, 'the fixture button has focus').not.toBeNull();
  return checkStop(page, stop as Stop);
}

test('contrast: the pixel fallback reports a ring and an edge that vanish into a gradient', async ({ page }) => {
  const failures = await fixtureStop(page, `linear-gradient(${BROWN}, ${BROWN})`, BROWN, BROWN);
  expect(failures.join('\n')).toMatch(/focus ring rgb\(138, 79, 0\) is 1\.00:1/);
  expect(failures.join('\n')).toMatch(/control edge rgb\(138, 79, 0\) is 1\.00:1/);
});

test('contrast: the pixel fallback passes a dark ring and edge on a light gradient', async ({ page }) => {
  expect(await fixtureStop(page, 'linear-gradient(90deg, #ffffff, #eeeeee)', '#1f1a14', '#1f1a14')).toEqual([]);
});

test('contrast: the pixel fallback fails a ring when a large part of its band is under 3:1', async ({ page }) => {
  const failures = await fixtureStop(page, `linear-gradient(90deg, #ffffff, ${BROWN})`, BROWN, '#000000');
  expect(failures.join('\n')).toMatch(/focus ring rgb\(138, 79, 0\) is 1\.\d\d:1/);
});

test('contrast: the pixel fallback allows a few pixels of content under the ring', async ({ page }) => {
  // A 3 px dot of the ring colour sits inside the ring band (the band starts 2 px outside the 16 px padding box).
  const dot = `<span style="position:absolute;left:100px;top:12px;width:3px;height:3px;background:${BROWN}"></span>`;
  expect(await fixtureStop(page, 'linear-gradient(90deg, #ffffff, #f4f4f4)', BROWN, '#1f1a14', dot)).toEqual([]);
});

test('contrast: the pixel fallback waits for a script-driven fade to finish (3.6)', async ({ page }) => {
  // A full-page overlay of the ring colour fades out over 600 ms from a frame loop, which animations: 'disabled'
  // does not stop.
  const overlay = `<div id="veil" style="position:fixed;inset:0;background:${BROWN}"></div><script>
    const veil = document.getElementById('veil'); const t0 = performance.now();
    const step = (t) => { const k = (t - t0) / 600; if (k >= 1) { veil.remove(); return; }
      veil.style.opacity = String(1 - k); requestAnimationFrame(step); };
    requestAnimationFrame(step);</script>`;
  expect(await fixtureStop(page, 'linear-gradient(90deg, #ffffff, #f4f4f4)', BROWN, '#1f1a14', overlay)).toEqual([]);
});
