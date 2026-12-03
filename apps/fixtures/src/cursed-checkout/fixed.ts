/** Cursed Checkout — the fixed path (`?fixed=1`). Owned by the Kiro bugfix spec (G-32) later.
 *
 *  Everything that differs from the cursed path lives here, so the fix stays reviewable:
 *  - a "Fixed" badge in the header, and a visible focus ring on the gift-wrap control;
 *  - the close control is a real <button aria-label="Close">, in the tab ring;
 *  - Escape closes the promo from anywhere inside it;
 *  - closing returns focus to the Checkout button that opened it;
 *  - "Place order" is a real <button> and navigates to the confirmation page.
 *
 *  Completable with only Tab, Shift+Tab, Enter, Space and Escape.
 */

import { moveFocusWithin } from '../focus-loop';
import {
  closePromo,
  emailIsValid,
  openPromo,
  showEmailError,
  type CursedPage,
} from './page';

function closeAndRestoreFocus(page: CursedPage): void {
  // Reveal the details step and hand focus back to the opener. Deliberately no custom scrolling:
  // a scroll here can move the element that owns focus out of the viewport on a short screen, and
  // it only papers over the real issue in the recorder (viewport rects captured at two different
  // scroll offsets make a forward Tab look like "focus jumped backwards" — tracked in #103).
  closePromo(page);
  page.checkout.focus();
  // The opener must be visible as well as focused: on a short screen it can sit below the fold when
  // the details step appears. Scroll it (and only it) into view; the backwards-focus hint is a
  // recorder artefact tracked separately in #103, not something to paper over here.
  page.checkout.scrollIntoView({ block: 'nearest', behavior: 'auto' });
}

export function mountFixed(page: CursedPage): void {
  // Fixed-only polish. The cursed profile keeps the bugs on purpose; this one is the same shop
  // after the fix, so it says so and restores the two things the bugs removed.
  const header = document.querySelector<HTMLElement>('.site-header');
  if (header !== null) {
    const badge = document.createElement('p');
    badge.className = 'badge';
    badge.setAttribute('data-testid', 'fixed-badge');
    badge.textContent = 'Fixed';
    header.append(badge);
  }

  const howTo = document.querySelector<HTMLElement>('[data-testid="how-to"]');
  if (howTo !== null) {
    howTo.textContent =
      'Keyboard only: Tab to Checkout, press Enter, press Escape to leave the popup, then Tab to Place order.';
  }

  // Bug 3 in the cursed profile: a focusable control with no visible focus indicator. The fixed
  // profile restores the ring (see .gift-wrap__box.fixed-focus in shop.css).
  document.getElementById('gift-wrap')?.classList.add('fixed-focus');

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'close';
  close.id = 'promo-close';
  close.setAttribute('data-testid', 'promo-close');
  close.setAttribute('aria-label', 'Close');
  close.textContent = '×';
  close.addEventListener('click', () => {
    closeAndRestoreFocus(page);
  });
  page.closeSlot.append(close);

  page.checkout.addEventListener('click', () => {
    openPromo(page);
  });

  document.addEventListener('keydown', (event) => {
    if (page.promo.hidden) {
      return;
    }
    if (event.key === 'Escape') {
      // Escape is a real exit: hide the promo, reveal the details step, and put focus back on
      // the Checkout button that opened it. preventDefault keeps a future native <dialog> from
      // also closing itself and restoring focus a second time.
      event.preventDefault();
      closeAndRestoreFocus(page);
      return;
    }
    if (event.key !== 'Tab') {
      return;
    }
    event.preventDefault();
    moveFocusWithin(page.dialog, event.shiftKey ? -1 : 1);
  });

  page.form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (emailIsValid(page.email.value)) {
      closeAndRestoreFocus(page);
      return;
    }
    showEmailError(page);
  });

  const placeOrder = document.createElement('button');
  placeOrder.type = 'button';
  placeOrder.className = 'button button--primary';
  placeOrder.id = 'place-order';
  placeOrder.setAttribute('data-testid', 'place-order');
  placeOrder.textContent = 'Place order';
  placeOrder.addEventListener('click', () => {
    window.location.assign('./confirmation/?fixed=1');
  });
  page.placeOrderSlot.append(placeOrder);
}
