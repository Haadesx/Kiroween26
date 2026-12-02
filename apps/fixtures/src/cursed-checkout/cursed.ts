/** Cursed Checkout — the default path, and the point of the fixture.
 *
 *  Two deliberate bugs, both mouse-only escape hatches:
 *  1. The promo modal wraps Tab/Shift+Tab inside itself and swallows Escape. Its only
 *     close control is a <div> (not focusable, no role), so a keyboard user is trapped.
 *  2. On the details step, "Place order" is a <div>, so the order cannot be placed.
 *
 *  Kept deliberately separate from fixed.ts: the Kiro bugfix spec (G-32) owns the
 *  fixed branch, and this file is what the trap finding is *supposed* to describe.
 */

import { moveFocusWithin } from '../focus-loop';
import {
  closePromo,
  emailIsValid,
  openPromo,
  showCovenNotice,
  showEmailError,
  type CursedPage,
} from './page';

export function mountCursed(page: CursedPage): void {
  // Bug 1a: a div, so it never enters the tab ring and has no accessible role.
  const close = document.createElement('div');
  close.className = 'close';
  close.id = 'promo-close';
  close.setAttribute('data-testid', 'promo-close');
  close.textContent = '×';
  close.addEventListener('click', () => {
    closePromo(page);
  });
  page.closeSlot.append(close);

  page.checkout.addEventListener('click', () => {
    openPromo(page);
  });

  // Bug 1b: Tab and Shift+Tab wrap inside the dialog, Escape is swallowed. The listener
  // sits on the document (not the dialog) so focus cannot slip out through a gap.
  document.addEventListener('keydown', (event) => {
    if (page.promo.hidden) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      return;
    }
    if (event.key !== 'Tab') {
      return;
    }
    event.preventDefault();
    moveFocusWithin(page.dialog, event.shiftKey ? -1 : 1);
  });

  // Join never releases the user: an empty or invalid address gets the inline error, and a
  // valid one still only gets a notice. TabQuest never types, but neither can a visitor.
  page.form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (emailIsValid(page.email.value)) {
      showCovenNotice(page);
      return;
    }
    showEmailError(page);
  });

  // Bug 2: "Place order" is a div, so it is unreachable — visually a button, never focusable.
  const placeOrder = document.createElement('div');
  placeOrder.className = 'fake-button';
  placeOrder.id = 'place-order';
  placeOrder.setAttribute('data-testid', 'place-order');
  placeOrder.textContent = 'Place order';
  placeOrder.addEventListener('click', () => {
    window.location.assign('./confirmation/');
  });
  page.placeOrderSlot.append(placeOrder);
}
