// Fresh-context helpers for the two-level explorer (G-20, codex lane).
//
// explore() never reuses a page for a different exploration branch: each ring walk and each
// key probe gets its own BrowserContext, so a branch can not inherit another branch's DOM
// state (open dialog, expanded menu, typed text). The caller owns the Browser; this module
// only owns the contexts it opens and hands back.
import type { Browser, BrowserContext, Page } from 'playwright';
import type { Key } from '@tabquest/core';
import { installRecorder, pressKey, stabilize } from './recorder/index.js';

export interface FreshPage {
  context: BrowserContext;
  page: Page;
}

// Fixed viewport/locale make focus rectangles and geometry identical between runs (AT4).
const CONTEXT_OPTIONS = {
  viewport: { width: 1280, height: 720 },
  deviceScaleFactor: 1,
  locale: 'en-US',
  timezoneId: 'UTC',
  reducedMotion: 'no-preference',
} as const;

/**
 * Open a context, install the recorder before the first document exists, then load `url`.
 * `timeoutMs` is the remaining slice of the exploration budget, so a slow page can not blow
 * the task's overall timeout.
 */
export async function openFreshPage(browser: Browser, url: string, timeoutMs = 30_000): Promise<FreshPage> {
  const context = await browser.newContext(CONTEXT_OPTIONS);
  try {
    const page = await context.newPage();
    await installRecorder(page);
    await page.goto(url, { waitUntil: 'load', timeout: timeoutMs });
    await stabilize(page);
    return { context, page };
  } catch (error) {
    await context.close();
    throw error;
  }
}

/** Press one key, let the recorder settle the DOM, and absorb a navigation if one started. */
export async function pressKeyAndSettle(page: Page, key: Key): Promise<void> {
  await pressKey(page, key);
  // Two requestAnimationFrame turns (recorder contract) give a synchronous handler time to
  // start its navigation before we ask about load state.
  await stabilize(page);
  // Resolves immediately when the current document already finished loading; waits for the
  // new document when Enter/Space started one (including a reload of the same URL). Bounded so
  // a hung resource can not stall the exploration budget.
  try {
    await page.waitForLoadState('load', { timeout: 5_000 });
  } catch {
    // Still busy: observe whatever state is reachable rather than hanging.
  }
}

export async function replayKeys(page: Page, keys: readonly Key[]): Promise<void> {
  for (const key of keys) await pressKeyAndSettle(page, key);
}
