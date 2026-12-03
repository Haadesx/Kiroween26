// Feature: keyboard-explorer, Property 18: Window scroll does not move a captured rect
// (backwards-wisp Property 11; Requirement 2.7, backwards-wisp Requirement 9; G-63, #103)
import fc from 'fast-check';
import { chromium, type Browser, type Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { installRecorder, pressKey, snapshotFocus, stabilize } from './index.js';

const LAUNCH_TIMEOUT = 120_000;
const PROPERTY_TIMEOUT = 120_000;
const TEST_TIMEOUT = 30_000;

/** Seed used when `FC_SEED` is unset; the same default as the web suite (`traceArbitrary.ts`). */
const DEFAULT_SEED = 20261204;

function seedFromEnv(): number {
  const raw = process.env.FC_SEED;
  if (raw === undefined || raw.trim() === '') return DEFAULT_SEED;
  const seed = Number(raw);
  if (!Number.isInteger(seed) || seed < -0x80000000 || seed > 0xffffffff) {
    throw new Error(`FC_SEED must be a 32-bit integer, got "${raw}".`);
  }
  return seed;
}

/** 200 runs (testing steering) with a pinned seed, so every run checks the same cases. */
const RUNS = { numRuns: 200, seed: seedFromEnv() } as const;

/** The default Playwright page is 1280×720, the same viewport the explorer fixes in `reset.ts`. */
const VIEWPORT = { width: 1280, height: 720 };
const DOC = { width: 4000, height: 6000 };
const PROBE = { w: 80, h: 30 };

let browser: Browser;

beforeAll(async () => {
  browser = await chromium.launch();
}, LAUNCH_TIMEOUT);

afterAll(async () => {
  await browser.close();
});

/** `setContent` first, then the recorder: `setContent` drops document listeners (see recorder.test.ts). */
async function pageWith(html: string): Promise<Page> {
  const page = await browser.newPage({ viewport: VIEWPORT });
  await page.setContent(html);
  await installRecorder(page);
  await stabilize(page);
  return page;
}

/** A document larger than the viewport in both directions, with one absolutely placed button. */
const SCROLLABLE = `<!doctype html><html lang="en" style="scroll-behavior:auto"><body style="margin:0">
  <div style="position:relative;width:${DOC.width}px;height:${DOC.height}px">
    <button id="probe" style="position:absolute;left:0;top:0;width:${PROBE.w}px;height:${PROBE.h}px;margin:0;padding:0;border:0;box-sizing:border-box">Probe</button>
  </div>
</body></html>`;

/** Eight buttons, each 400 px below the last: Tab must scroll the 720 px viewport to reach them. */
const LONG_FORM = `<!doctype html><html lang="en" style="scroll-behavior:auto"><body style="margin:0">
  ${Array.from({ length: 8 }, (_, i) => `<button id="b${i + 1}" style="display:block;margin-top:400px">Field ${i + 1}</button>`).join('\n  ')}
</body></html>`;

interface Scroll {
  x: number;
  y: number;
}

/** Scrolls the window and returns where it actually landed, so a clamped scroll cannot pass silently. */
async function scrollTo(page: Page, to: Scroll): Promise<Scroll> {
  return page.evaluate(({ x, y }) => {
    window.scrollTo(x, y);
    return { x: window.scrollX, y: window.scrollY };
  }, to);
}

const maxScroll = { x: DOC.width - VIEWPORT.width, y: DOC.height - VIEWPORT.height };
const scrollArb: fc.Arbitrary<Scroll> = fc.record({
  x: fc.integer({ min: 0, max: maxScroll.x }),
  y: fc.integer({ min: 0, max: maxScroll.y }),
});
const placeArb = fc.record({
  x: fc.integer({ min: 0, max: DOC.width - PROBE.w }),
  y: fc.integer({ min: 0, max: DOC.height - PROBE.h }),
});

describe('focus rects are in document coordinates', () => {
  it(
    'Property 18: the same element has the same rect, its document position, at any two window scroll positions',
    async () => {
      const page = await pageWith(SCROLLABLE);
      try {
        await fc.assert(
          fc.asyncProperty(placeArb, scrollArb, scrollArb, async (place, first, second) => {
            await page.evaluate(({ x, y }) => {
              const probe = document.getElementById('probe') as HTMLButtonElement;
              probe.style.left = `${x}px`;
              probe.style.top = `${y}px`;
              probe.focus({ preventScroll: true });
            }, place);

            expect(await scrollTo(page, first)).toEqual(first);
            const atFirst = await snapshotFocus(page);
            expect(await scrollTo(page, second)).toEqual(second);
            const atSecond = await snapshotFocus(page);

            const expected = { x: place.x, y: place.y, w: PROBE.w, h: PROBE.h };
            expect(atFirst.selector).toBe('#probe');
            expect(atFirst.rect).toEqual(expected);
            expect(atSecond.rect).toEqual(expected);
          }),
          RUNS,
        );
      } finally {
        await page.close();
      }
    },
    PROPERTY_TIMEOUT,
  );

  it(
    'a Tab walk down a page taller than the viewport gives strictly increasing rect.y (#103)',
    async () => {
      const page = await pageWith(LONG_FORM);
      try {
        const ys: number[] = [];
        for (let i = 0; i < 8; i++) {
          const snap = await pressKey(page, 'Tab');
          expect(snap.selector).toBe(`#b${i + 1}`);
          ys.push(snap.rect!.y);
        }
        // The walk must really have scrolled, or the ordering below proves nothing.
        expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
        for (let i = 1; i < ys.length; i++) expect(ys[i]!).toBeGreaterThan(ys[i - 1]!);
      } finally {
        await page.close();
      }
    },
    TEST_TIMEOUT,
  );
});
