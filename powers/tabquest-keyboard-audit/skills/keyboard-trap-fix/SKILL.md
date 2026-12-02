---
name: keyboard-trap-fix
description: Fix keyboard traps, unreachable controls and lost focus in modals and custom widgets, then prove the fix by replaying the same key sequence.
---

# Fix keyboard traps

Start from an audit result (see the `keyboard-trap-audit` skill) with a reproduction sequence. Fix the cause, then replay the same keys.

## Fix patterns

### 1. Escape closes the modal and returns focus to the opener

```js
let opener = null;

function openPromo(trigger) {
  opener = trigger;
  promo.hidden = false;
  promo.querySelector('input').focus();
}

function closePromo() {
  promo.hidden = true;
  opener?.focus(); // without this, focus falls to <body> (FOCUS LOST)
}

promo.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closePromo();
});
```

### 2. The close control is a real button

```html
<!-- Before: not focusable, not operable from the keyboard -->
<span class="close" onclick="closePromo()">x</span>

<!-- After: tab stop, Enter and Space work, named for assistive tech -->
<button type="button" class="close" aria-label="Close">x</button>
```

### 3. Prefer a native `<dialog>` opened with `showModal()`

The browser handles focus containment, Escape, and the backdrop.

```html
<dialog id="promo" aria-labelledby="promo-title">
  <h2 id="promo-title">Join the Coven</h2>
  <form method="dialog">
    <label>Email <input type="email" name="email" /></label>
    <button value="join">Join</button>
    <button value="cancel" aria-label="Close">x</button>
  </form>
</dialog>
```

```js
const promo = document.getElementById('promo');
checkout.addEventListener('click', () => promo.showModal());
// Closing a native modal dialog returns focus to the element that opened it.
```

### 4. Never use a `<div onclick>` for an action

A `div` has no role, no tab stop and no Enter or Space handling. Use `<button type="button">` for actions and `<a href>` for navigation. If you truly cannot, you need `role`, `tabindex="0"`, and key handlers for both Enter and Space, which is more code than the button.

### 5. No positive `tabindex`

`tabindex="3"` rewrites the Tab order for the whole page and usually creates a loop or a skipped control. Use `0` to add an element to the natural order, `-1` to make it focusable by script only, and fix the DOM order instead of numbering it.

```html
<!-- Before -->
<button tabindex="2">Place order</button>
<!-- After: natural DOM order decides -->
<button>Place order</button>
```

## Keep intentional containment

Do not remove focus containment from a modal to "fix" a loop. The loop is correct as long as Escape or a Close button leaves it. Add the exit, not an escape hatch from the ring.

## Verify the fix

1. Reload the page and replay the exact key sequence from the audit's "Shortest reproduction", one press at a time, with the same rules (keys only, no clicks, no injected JS).
2. Confirm the exit that was missing now works: Escape closes the modal, or Tab reaches the Close button and Enter closes it.
3. Confirm focus lands on the opener, not `body`.
4. Continue to the task goal and confirm it is reached by keys alone.
5. Re-run the whole walk once. A fix for one ring can expose another.

Report before and after as two short logs, using the audit report shape. State that the result is a bounded keyboard audit.

If the project has TabQuest's CLI, `codegen` turns the finding into a regression test; see the `tabquest-cli` skill.
