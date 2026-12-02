import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';

/** Every page the fixture app must serve (paths are relative to the config's baseURL). */
export const CURSED = '/cursed-checkout/';
export const CURSED_FIXED = '/cursed-checkout/?fixed=1';
export const CONFIRMATION = '/cursed-checkout/confirmation/';
export const CONFIRMATION_FIXED = '/cursed-checkout/confirmation/?fixed=1';
export const SETTINGS = '/haunted-settings/';

export interface FocusStep {
  /** Element id, or a tag+label fallback for controls that have no id. */
  id: string;
  /** True when focus sits inside an open dialog or a [role=dialog][aria-modal=true]. */
  inDialog: boolean;
}

/** What owns focus right now, in a form stable enough to compare across runs. */
export async function snapshotFocus(page: Page): Promise<FocusStep> {
  return page.evaluate(() => {
    const active = document.activeElement;
    if (active === null) return { id: '<none>', inDialog: false };
    const label = active.getAttribute('aria-label') ?? active.textContent?.trim() ?? '';
    return {
      id: active.id || `${active.tagName.toLowerCase()}:${label.slice(0, 40)}`,
      inDialog: active.closest('[role="dialog"][aria-modal="true"], dialog[open]') !== null,
    };
  });
}

/** Tabs forward until `target` owns focus, so a fixture regression fails with a clear message. */
export async function tabTo(page: Page, target: Locator, maxPresses = 40): Promise<void> {
  for (let i = 0; i < maxPresses; i += 1) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  await expect(target, `focus never reached this control after ${maxPresses} Tab presses`).toBeFocused();
}

/** True when focus sits inside `scope` and is not parked on <body>. */
export async function focusIsInside(scope: Locator): Promise<boolean> {
  return scope.evaluate((el) => {
    const active = document.activeElement;
    return active !== null && active !== document.body && el.contains(active);
  });
}

/**
 * True when focus reached a control outside `scope`. A native modal dialog's ring wraps through
 * <body> for one Tab stop (Chromium hands focus to the browser chrome), which is not an escape —
 * so body counts as "still contained" here. Use `focusIsInside` when body must not appear at all.
 */
export async function focusLeftDialog(scope: Locator): Promise<boolean> {
  return scope.evaluate((el) => {
    const active = document.activeElement;
    return active !== null && active !== document.body && !el.contains(active);
  });
}

/**
 * The promo modal's dismiss control. The cursed page hides it as a mouse-only element and the
 * fixed page exposes it as a real button, so match on what both variants share: testid and id
 * before the visible glyph, and never on a class name (`closed-notice` would match those).
 */
export function closeControl(scope: Locator): Locator {
  return scope
    .locator('[data-testid*="close" i], [id*="close" i], [aria-label*="close" i]')
    .or(scope.getByText('×', { exact: true }))
    .first();
}

/**
 * Plays the keyboard user who walks into the promo modal and fights it: Tab x10, Shift+Tab x10,
 * Escape x3. Returns focus after every press so callers can assert containment or determinism.
 */
export async function fightThePromoModal(page: Page): Promise<FocusStep[]> {
  const sequence: FocusStep[] = [];
  await tabTo(page, page.getByRole('button', { name: 'Checkout' }));
  sequence.push(await snapshotFocus(page));

  await page.keyboard.press('Enter');
  sequence.push(await snapshotFocus(page));

  for (let i = 0; i < 10; i += 1) {
    await page.keyboard.press('Tab');
    sequence.push(await snapshotFocus(page));
  }
  for (let i = 0; i < 10; i += 1) {
    await page.keyboard.press('Shift+Tab');
    sequence.push(await snapshotFocus(page));
  }
  for (let i = 0; i < 3; i += 1) {
    await page.keyboard.press('Escape');
    sequence.push(await snapshotFocus(page));
  }
  return sequence;
}

/** axe violations at wcag2a/wcag2aa that are serious or critical, formatted for a readable failure. */
export async function seriousAxeViolations(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  return results.violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map((violation) => `${violation.id} [${violation.impact ?? 'unknown'}]: ${violation.help}`);
}
