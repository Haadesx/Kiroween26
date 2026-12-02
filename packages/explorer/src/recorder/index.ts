import type { DomSignature, FocusSnapshot, Key } from '@tabquest/core';
import type { Page } from 'playwright';

import { pageRuntime, type PageCommand, type PageResult } from './page-runtime.js';

/** Playwright key names; Space is the literal space character it expects. */
const KEY_PRESS: Record<Key, string> = {
  Tab: 'Tab',
  'Shift+Tab': 'Shift+Tab',
  Enter: 'Enter',
  Space: ' ',
  Escape: 'Escape',
};

/**
 * Installs the focus log. Call it once per document, before `page.goto`: the init script only fires
 * on the next document.
 *
 * Calling it again is safe and simply restarts the log — which is what `page.setContent()` needs,
 * because replacing a document's content drops its listeners while keeping `window`.
 */
export async function installRecorder(page: Page, logFocus = true): Promise<void> {
  const command = { kind: 'install', logFocus } as const;
  await page.addInitScript<PageCommand>(pageRuntime, command);
  await page.evaluate<PageResult, PageCommand>(pageRuntime, command);
}

/** Errors Playwright raises when the document under an `evaluate` is replaced by a navigation. */
const DOCUMENT_SWAP = /Execution context was destroyed|Cannot find context with specified id|frame was detached/i;
/** Initial attempt plus up to three recoveries, enough for a short redirect chain. */
const MAX_DOCUMENT_SWAPS = 4;

function isDocumentSwap(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return DOCUMENT_SWAP.test(message);
}

async function twoFrames(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
}

async function retryOnDocumentSwap<R>(page: Page, run: () => Promise<R>): Promise<R> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      // A page that navigated has a fresh document: it needs its own two frames, so retry there.
      // Every other failure (closed browser, page error, broken selector) must surface unchanged.
      if (attempt >= MAX_DOCUMENT_SWAPS || !isDocumentSwap(error)) throw error;
      await page.waitForLoadState('domcontentloaded');
    }
  }
}

/** Two animation frames: enough for focus styles and layout to settle. No fixed sleeps on purpose. */
export async function stabilize(page: Page): Promise<void> {
  await retryOnDocumentSwap(page, () => twoFrames(page));
}

export async function snapshotFocus(page: Page): Promise<FocusSnapshot> {
  const result = await page.evaluate<PageResult, PageCommand>(pageRuntime, { kind: 'snapshot' });
  if (result.kind !== 'snapshot') throw new Error(`recorder: snapshotFocus got '${result.kind}'`);
  return result.focus;
}

/** Deliver a real key and settle focus and layout before the next key. */
export async function pressAndSettle(page: Page, key: Key): Promise<void> {
  try {
    await page.keyboard.press(KEY_PRESS[key]);
  } catch (error) {
    // The key press can be what navigates the page, so its own dispatch may not survive the swap.
    // It was still delivered: settle the new document instead of pressing again (a second Enter on
    // a link would navigate twice).
    if (!isDocumentSwap(error)) throw error;
    if (key === 'Shift+Tab') await page.keyboard.up('Shift').catch(() => undefined);
  }
  await stabilize(page);
}

export async function pressKey(page: Page, key: Key): Promise<FocusSnapshot> {
  await pressAndSettle(page, key);
  return retryOnDocumentSwap(page, () => snapshotFocus(page));
}

export async function domSignature(page: Page): Promise<DomSignature> {
  const result = await page.evaluate<PageResult, PageCommand>(pageRuntime, { kind: 'signature' });
  if (result.kind !== 'signature') throw new Error(`recorder: domSignature got '${result.kind}'`);
  return result.signature;
}

export async function visibleText(page: Page): Promise<string> {
  const result = await page.evaluate<PageResult, PageCommand>(pageRuntime, { kind: 'text' });
  if (result.kind !== 'text') throw new Error(`recorder: visibleText got '${result.kind}'`);
  return result.text;
}

/** Selectors of every `focusin` since the page loaded, in order. Empty until installRecorder ran. */
export async function focusLog(page: Page): Promise<string[]> {
  const result = await page.evaluate<PageResult, PageCommand>(pageRuntime, { kind: 'log' });
  if (result.kind !== 'log') throw new Error(`recorder: focusLog got '${result.kind}'`);
  return result.log;
}

/** Read the explorer's state inputs together, in the same document. */
export async function explorationState(page: Page): Promise<Extract<PageResult, { kind: 'state' }>> {
  const result = await page.evaluate<PageResult, PageCommand>(pageRuntime, { kind: 'state' });
  if (result.kind !== 'state') throw new Error(`recorder: explorationState got '${result.kind}'`);
  return result;
}
