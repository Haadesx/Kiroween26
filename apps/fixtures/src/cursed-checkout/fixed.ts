/** Cursed Checkout — the fixed path (`?fixed=1`). Owned by the Kiro bugfix spec (G-32) later.
 *
 *  Everything that differs from the cursed path lives here, so the fix stays reviewable:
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
  closePromo(page);
  page.checkout.focus();
}

export function mountFixed(page: CursedPage): void {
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
      // Swallow the default too, so the handler keeps working if G-32 ever swaps the promo
      // for a real <dialog> (where Escape would otherwise close it a second time).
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
