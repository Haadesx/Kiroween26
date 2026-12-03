// Fresh-context helpers for the two-level explorer (G-20, codex lane).
//
// explore() never reuses a page for a different exploration branch: each ring walk and each
// key probe gets its own BrowserContext, so a branch can not inherit another branch's DOM
// state (open dialog, expanded menu, typed text). The caller owns the Browser; this module
// only owns the contexts it opens and hands back.
import process from 'node:process';
import type { Browser, Page } from 'playwright';
import { installRecorder, stabilize } from './recorder/index.js';

export class ExplorationTimeout extends Error {}

// Fixed viewport/locale make focus rectangles and geometry identical between runs (AT4).
const CONTEXT_OPTIONS = {
  viewport: { width: 1280, height: 720 },
  deviceScaleFactor: 1,
  locale: 'en-US',
  timezoneId: 'UTC',
  // The product supports prefers-reduced-motion; the dogfood opts into it so the
  // startup autoplay (#100) cannot mutate the replay state between a probe's replay
  // and its observation. Defaults to the AT1-AT4 behaviour (no-preference).
  reducedMotion: process.env.TABQUEST_REDUCED_MOTION === 'reduce' ? 'reduce' : 'no-preference',
} as const;

export async function withFreshPage<T>(
  browser: Browser,
  url: string,
  deadline: number,
  run: (page: Page) => Promise<T>,
): Promise<T> {
  const timeout = 'TabQuest exploration timed out';
  if (performance.now() >= deadline) throw new ExplorationTimeout(timeout);
  const context = await browser.newContext(CONTEXT_OPTIONS);
  let closing: Promise<void> | undefined;
  // Closing the context interrupts pending navigation and evaluation, including animation frames.
  const timer = setTimeout(
    () => {
      closing = context.close({ reason: timeout });
      void closing.catch(() => undefined);
    },
    Math.max(0, deadline - performance.now()),
  );
  try {
    if (performance.now() >= deadline) throw new ExplorationTimeout(timeout);
    const page = await context.newPage();
    // Exploration needs the pre-key blur origin, and never reads the focus log.
    await installRecorder(page, false);
    await page.goto(url, { waitUntil: 'load', timeout: 0 });
    await stabilize(page);
    return await run(page);
  } catch (error) {
    if (closing) throw new ExplorationTimeout(timeout, { cause: error });
    throw error;
  } finally {
    clearTimeout(timer);
    await (closing ?? context.close());
  }
}
