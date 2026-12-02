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
 * Installs the focus log. Call it once per page, before `page.goto`.
 *
 * The init script only fires on the next document, so the current document gets the same install
 * too: `page.setContent()` keeps the window but drops document listeners, which would otherwise
 * leave `focusLog()` empty for tests that build pages with `setContent` instead of navigating.
 */
export async function installRecorder(page: Page): Promise<void> {
  await page.addInitScript<PageCommand>(pageRuntime, { kind: 'install' });
  await page.evaluate<PageResult, PageCommand>(pageRuntime, { kind: 'install' });
}

/** Two animation frames: enough for focus styles and layout to settle. No fixed sleeps on purpose. */
export async function stabilize(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
}

export async function snapshotFocus(page: Page): Promise<FocusSnapshot> {
  const result = await page.evaluate<PageResult, PageCommand>(pageRuntime, { kind: 'snapshot' });
  if (result.kind !== 'snapshot') throw new Error(`recorder: snapshotFocus got '${result.kind}'`);
  return result.focus;
}

export async function pressKey(page: Page, key: Key): Promise<FocusSnapshot> {
  await page.keyboard.press(KEY_PRESS[key]);
  await stabilize(page);
  return snapshotFocus(page);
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
