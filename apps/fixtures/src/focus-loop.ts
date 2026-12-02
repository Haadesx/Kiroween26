/** Tab-key focus rotation shared by the checkout modal and the native settings dialog.
 *  Markup-agnostic on purpose: the *policy* (trap vs. escapable loop) lives in
 *  cursed-checkout/cursed.ts, cursed-checkout/fixed.ts and haunted-settings/main.ts.
 *
 *  Needed because Chromium moves focus to the browser chrome (body in headless) when Tab
 *  runs past the last control of a modal dialog, which a recorder would see as focus-lost. */

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export function focusablesWithin(root: ParentNode): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (element) => element.closest('[hidden]') === null,
  );
}

/** Move focus one step inside `container`, wrapping at both ends. */
export function moveFocusWithin(container: HTMLElement, direction: 1 | -1): void {
  const items = focusablesWithin(container);
  if (items.length === 0) {
    return;
  }
  const active = document.activeElement;
  const current = active instanceof HTMLElement ? items.indexOf(active) : -1;
  const nextIndex =
    current === -1
      ? direction === 1
        ? 0
        : items.length - 1
      : (current + direction + items.length) % items.length;
  items[nextIndex]?.focus();
}
