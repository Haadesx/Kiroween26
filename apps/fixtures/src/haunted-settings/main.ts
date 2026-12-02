import '../styles/base.css';
import '../styles/shop.css';

import { byId } from '../dom';
import { moveFocusWithin } from '../focus-loop';

const changeFamiliar = byId<HTMLButtonElement>('change-familiar');
const dialog = byId<HTMLDialogElement>('familiar-dialog');
const familiarSelect = byId<HTMLSelectElement>('familiar-select');
const currentFamiliar = byId<HTMLElement>('current-familiar');

changeFamiliar.addEventListener('click', () => {
  if (!dialog.open) {
    dialog.showModal();
  }
});

// Closing a modal dialog restores focus to its opener as part of the close steps themselves
// (before the queued `close` event runs). Do NOT focus the opener from a `close` listener: the
// event is a task, so the call can land after the user has already Tabbed onward and yank focus
// back to this button — which silently swallows the next Enter and reopens the dialog.

// showModal() makes the rest of the page inert and Escape closes the dialog natively.
// Chromium still hands focus to the browser chrome when Tab runs past the last control,
// so the ring is completed here. Escape is deliberately untouched: it is the way out,
// which is what makes this an intentional loop rather than a trap.
document.addEventListener('keydown', (event) => {
  if (!dialog.open || event.key !== 'Tab') {
    return;
  }
  event.preventDefault();
  moveFocusWithin(dialog, event.shiftKey ? -1 : 1);
});

byId<HTMLButtonElement>('familiar-confirm').addEventListener('click', () => {
  currentFamiliar.textContent = familiarSelect.value;
  dialog.close();
});

byId<HTMLButtonElement>('familiar-cancel').addEventListener('click', () => {
  dialog.close();
});

byId<HTMLButtonElement>('save-settings').addEventListener('click', () => {
  byId<HTMLElement>('settings-status').textContent = 'Settings saved';
});
