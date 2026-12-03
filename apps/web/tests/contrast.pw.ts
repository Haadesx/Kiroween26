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
  /** True when this element was already visited in this walk: the Tab order has wrapped. */
  readonly repeat: boolean;
}

interface Layer {
  readonly color: string;
  readonly image: string;
  readonly tag: string;
}

const PAGE_WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 };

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
      ownLayers: layersFrom(el),
      outerLayers: layersFrom(el.parentElement),
      isControl: tag === 'button' || tag === 'select',
      repeat,
    };
  });
}

/** One failure line per measurement under 3:1 or not measurable; empty when the stop passes. */
function checkStop(stop: Stop): string[] {
  const failures: string[] = [];
  const outer = effectiveBackground(stop.outerLayers);
  const own = effectiveBackground(stop.ownLayers);

  // An outline with a negative offset is drawn inside the box, on the element's own background.
  const ringBackground = stop.outlineOffset < 0 ? own : outer;
  const ring = parseColor(stop.outlineColor);
  if (stop.outlineStyle === 'none' || stop.outlineWidth <= 0) {
    failures.push(
      `${stop.description}: no outline to measure (outline-style ${stop.outlineStyle}, width ${stop.outlineWidth}px)`,
    );
  } else if (ring === null || ringBackground === null) {
    failures.push(
      `${stop.description}: focus ring not measurable (colour ${stop.outlineColor}, background has an image or an unknown colour)`,
    );
  } else {
    const ratio = contrastRatio(composite(ring, ringBackground), ringBackground);
    if (ratio < NON_TEXT_MIN)
      failures.push(
        `${stop.description}: focus ring ${stop.outlineColor} is ${ratio.toFixed(2)}:1 against its background`,
      );
  }

  if (stop.isControl && stop.borderStyle !== 'none' && stop.borderWidth > 0) {
    const edge = parseColor(stop.borderColor);
    if (edge === null || outer === null) {
      failures.push(`${stop.description}: control edge not measurable (colour ${stop.borderColor})`);
    } else {
      const ratio = contrastRatio(composite(edge, outer), outer);
      if (ratio < NON_TEXT_MIN)
        failures.push(
          `${stop.description}: control edge ${stop.borderColor} is ${ratio.toFixed(2)}:1 against the background around it`,
        );
    }
  }
  return failures;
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
    failures.push(...checkStop(stop));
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
