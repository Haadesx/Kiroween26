/** Shared checkout state for both variants: element refs, modal open/close, cart wiring.
 *  Behaviour that differs between the cursed and fixed paths lives in cursed.ts / fixed.ts. */

import { byId, slot } from '../dom';

export interface CursedPage {
  readonly promo: HTMLElement;
  readonly dialog: HTMLElement;
  readonly form: HTMLFormElement;
  readonly email: HTMLInputElement;
  readonly error: HTMLElement;
  readonly checkout: HTMLButtonElement;
  readonly list: HTMLUListElement;
  readonly empty: HTMLElement;
  readonly total: HTMLElement;
  readonly details: HTMLElement;
  readonly closeSlot: HTMLElement;
  readonly placeOrderSlot: HTMLElement;
}

export function readCursedPage(): CursedPage {
  return {
    promo: byId<HTMLElement>('promo'),
    dialog: byId<HTMLElement>('promo-dialog'),
    form: byId<HTMLFormElement>('promo-form'),
    email: byId<HTMLInputElement>('promo-email'),
    error: byId<HTMLElement>('promo-error'),
    checkout: byId<HTMLButtonElement>('checkout'),
    list: byId<HTMLUListElement>('cart-list'),
    empty: byId<HTMLElement>('cart-empty'),
    total: byId<HTMLElement>('cart-total-amount'),
    details: byId<HTMLElement>('details'),
    closeSlot: slot('promo-close'),
    placeOrderSlot: slot('place-order'),
  };
}

export function openPromo(page: CursedPage): void {
  page.promo.hidden = false;
  page.email.focus();
}

/** Hiding the modal also reveals the details step, on both variants. */
export function closePromo(page: CursedPage): void {
  page.promo.hidden = true;
  page.details.hidden = false;
}

export function emailIsValid(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

/** Inline error, modal stays open. Focus is pulled back to the field it describes. */
export function showEmailError(page: CursedPage): void {
  page.error.textContent = 'Enter a valid email to join the coven.';
  page.error.hidden = false;
  page.email.setAttribute('aria-invalid', 'true');
  page.email.setAttribute('aria-describedby', 'promo-error');
  page.email.focus();
}

/** Even a perfectly good address does not get anyone out: this modal has no keyboard exit. */
export function showCovenNotice(page: CursedPage): void {
  page.error.textContent = 'The coven has your email. Someone will come for you.';
  page.error.hidden = false;
  page.email.removeAttribute('aria-invalid');
  page.email.setAttribute('aria-describedby', 'promo-error');
  page.email.focus();
}

/** Remove buttons are real buttons: removing an item keeps focus on the next control. */
export function wireCart(page: CursedPage): void {
  page.list.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    const button = target.closest<HTMLButtonElement>('button[data-remove]');
    if (button === null) {
      return;
    }
    button.closest('li')?.remove();
    const next = page.list.querySelector<HTMLButtonElement>('button[data-remove]');
    (next ?? page.checkout).focus();

    page.empty.hidden = page.list.querySelectorAll('li').length > 0;
    const amounts = Array.from(page.list.querySelectorAll<HTMLElement>('li[data-price]'), (item) =>
      Number(item.dataset.price ?? '0'),
    );
    page.total.textContent = String(amounts.reduce((sum, amount) => sum + amount, 0));
  });
}
