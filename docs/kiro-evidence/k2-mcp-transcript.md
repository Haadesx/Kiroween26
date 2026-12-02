Now let me navigate to the cursed checkout and begin the keyboard walk.
Good — the page has loaded. I can see the cart with items, a gift-wrap checkbox, and a Checkout button. No element is focused yet. Let me start the keyboard walk by pressing Tab repeatedly and snapshotting after each press.
Press 1: Tab → `link "Skip to cart"` [active] — focused. URL: cursed-checkout/. No dialog.
Press 2: Tab → `link "☾Potions & Peril"` [active]. URL: cursed-checkout/. No dialog.
Press 3: Tab → `button "Remove Ghost Lantern"` [active]. URL: cursed-checkout/. No dialog.
Press 4: Tab → `button "Remove Spirit Board"` [active]. URL: cursed-checkout/. No dialog.
Press 5: Tab → `checkbox "Gift-wrap in cobwebs (+2 galleons)"` [active]. URL: cursed-checkout/. No dialog.
Press 6: Tab → `button "Checkout"` [active]. URL: cursed-checkout/. No dialog. Now I'll press Enter to activate the Checkout button.
Press 7: Enter → A `dialog "Join the Coven"` opened. Focus landed on `textbox "Email"` [active] inside the dialog. URL unchanged. This is the promo modal trap. Let me continue tabbing inside the dialog to map its full ring.
Press 8: Tab → `button "Join"` [active] inside `dialog "Join the Coven"`. Focus is still inside the dialog.
Press 9: Tab → back to `textbox "Email"` [active] inside `dialog "Join the Coven"`. The dialog's Tab ring contains only two focusable elements: textbox and Join button. The `×` close button in `generic [ref=e36]` is not in the ring. Focus is confirmed cycling: textbox → Join → textbox → ...

Now let me try Escape to exit the dialog.
**Escape did nothing.** The dialog is still open, focus is still on `textbox "Email"` inside `dialog "Join the Coven"`. The trap is confirmed. Let me try Shift+Tab as well.
Press 11: Shift+Tab → moved backward within the dialog to `button "Join"` [active]. Still trapped inside `dialog "Join the Coven"`. Shift+Tab does not escape the dialog either — it just cycles backward within the two-element ring.

Now take the screenshot of the stuck state.
Screenshot saved. Now navigate to the fixed version and run the same walk.
Same initial state. Now Tab through to the Checkout button and activate it.
F1: Tab → `link "Skip to cart"` [active]. No dialog.
After 4 more tabs (presses F2–F5), focus is on `checkbox "Gift-wrap in cobwebs"` [active]. One more Tab to reach Checkout.
F6: Tab → `button "Checkout"` [active]. Now press Enter to open the dialog.
F7: Enter → `dialog "Join the Coven"` opened. Focus on `textbox "Email"` [active]. Critically, the fixed version has `button "Close"` (×) instead of a plain `generic` for the × — it is now a proper keyboard-accessible button. Let me check the Tab ring and test Escape.
**Escape worked.** The dialog is gone. Focus returned to `button "Checkout"` [active]. And now the page revealed a `region "Delivery details"` with shipping fields and a `button "Place order"`. Let me continue tabbing to reach "Place order" and complete the checkout.
F9: Tab → `textbox "Ship to"` [active] in `region "Delivery details"`. Read-only field.
F10: Tab → `textbox "Ship method"` [active]. Read-only. One more Tab to Place order.
F11: Tab → `button "Place order"` [active]. Now press Enter to complete the checkout.
The fixed checkout completed successfully. URL is now `.../confirmation/?fixed=1` and page title is "Order placed — Potions & Peril". The task predicate "Order placed" is visible in the heading.

Now I have all the data needed to write the report.

---

# TabQuest K2 — Cursed Checkout Keyboard Audit

**Audited by:** mate-kiro  
**Method:** Playwright MCP browser tools — keyboard presses only (Tab, Shift+Tab, Enter, Space, Escape). No mouse, no JavaScript injection, no synthetic focus.  
**Date:** 2026-12-02

---

## Run 1 — Buggy version

**URL:** `https://haadesx.github.io/Kiroween26/fixtures/cursed-checkout/`

### Full press table

| # | Key | Focused element (tag / role / name) | Inside dialog | URL |
|---|-----|--------------------------------------|---------------|-----|
| 1 | Tab | `a` / link / "Skip to cart" | — | `/cursed-checkout/` |
| 2 | Tab | `a` / link / "☾Potions & Peril" | — | `/cursed-checkout/` |
| 3 | Tab | `button` / "Remove Ghost Lantern" | — | `/cursed-checkout/` |
| 4 | Tab | `button` / "Remove Spirit Board" | — | `/cursed-checkout/` |
| 5 | Tab | `input[type=checkbox]` / "Gift-wrap in cobwebs (+2 galleons)" | — | `/cursed-checkout/` |
| 6 | Tab | `button` / "Checkout" | — | `/cursed-checkout/` |
| 7 | Enter | `input[type=text]` / textbox / "Email" | ✓ dialog "Join the Coven" | `/cursed-checkout/` |
| 8 | Tab | `button` / "Join" | ✓ dialog "Join the Coven" | `/cursed-checkout/` |
| 9 | Tab | `input[type=text]` / textbox / "Email" | ✓ dialog "Join the Coven" | `/cursed-checkout/` |
| 10 | Escape | `input[type=text]` / textbox / "Email" *(no change)* | ✓ dialog "Join the Coven" | `/cursed-checkout/` |
| 11 | Shift+Tab | `button` / "Join" | ✓ dialog "Join the Coven" | `/cursed-checkout/` |

### Where focus got stuck

After press 7 (Enter on "Checkout"), the "Join the Coven" dialog opened and focus entered it. The dialog's Tab ring contained exactly two elements: `textbox "Email"` and `button "Join"`. The `×` symbol in the top-right corner rendered as a plain `generic` element (not a button), so it had no tab stop and was not keyboard-operable.

**Tab cycling:** presses 7–9 and beyond loop endlessly between the two elements inside the dialog. Focus never leaves.

**Exit attempts:**

| Attempt | Key | Result |
|---------|-----|--------|
| Press 10 | Escape | No effect — dialog remained open, focus stayed on textbox "Email" |
| Press 11 | Shift+Tab | Moved backward within the dialog to "Join" — still trapped |

No keyboard sequence found to exit the dialog from inside it.

### Shortest reproduction sequence from a fresh page

```
Tab Tab Tab Tab Tab Tab Enter
```

Six Tab presses reach the Checkout button; Enter opens the dialog. From that point the user is permanently trapped — no keyboard exit exists on this version.

---

## Run 2 — Fixed version

**URL:** `https://haadesx.github.io/Kiroween26/fixtures/cursed-checkout/?fixed=1`

### Full press table

| # | Key | Focused element | Inside dialog | URL |
|---|-----|-----------------|---------------|-----|
| F1 | Tab | `a` / link / "Skip to cart" | — | `/?fixed=1` |
| F2 | Tab | `a` / link / "☾Potions & Peril" | — | `/?fixed=1` |
| F3 | Tab | `button` / "Remove Ghost Lantern" | — | `/?fixed=1` |
| F4 | Tab | `button` / "Remove Spirit Board" | — | `/?fixed=1` |
| F5 | Tab | `checkbox` / "Gift-wrap in cobwebs (+2 galleons)" | — | `/?fixed=1` |
| F6 | Tab | `button` / "Checkout" | — | `/?fixed=1` |
| F7 | Enter | `textbox` / "Email" | ✓ dialog "Join the Coven" | `/?fixed=1` |
| F8 | Escape | `button` / "Checkout" *(dialog closed, focus returned)* | — | `/?fixed=1` |
| F9 | Tab | `textbox` / "Ship to" (read-only) | — | `/?fixed=1` |
| F10 | Tab | `textbox` / "Ship method" (read-only) | — | `/?fixed=1` |
| F11 | Tab | `button` / "Place order" | — | `/?fixed=1` |
| F12 | Enter | *(page navigated — Order placed)* | — | `/confirmation/?fixed=1` |

### Does Escape leave the dialog on the fixed version?

**Yes.** Press F8 (Escape from inside the dialog) immediately closed the "Join the Coven" modal and returned focus to `button "Checkout"` on the main page. The dialog is no longer in the accessibility tree after that press.

The difference between the two versions: the buggy `×` is a `generic` with no role or tab stop; the fixed `×` is `button "Close"` with `cursor=pointer`, which the browser treats as keyboard-operable. The fixed version also handles the Escape key at the dialog level.

### Can the checkout be completed keyboard-only on the fixed version?

**Yes.** After dismissing the dialog with Escape, a "Delivery details" region appeared with pre-filled read-only shipping fields. Tabbing through them reached `button "Place order"`, and pressing Enter navigated to `https://haadesx.github.io/Kiroween26/fixtures/cursed-checkout/confirmation/?fixed=1` with page title **"Order placed — Potions & Peril"** — the task-completion predicate is satisfied.

---

## Summary

| Behaviour | Buggy (`/cursed-checkout/`) | Fixed (`?fixed=1`) |
|-----------|-----------------------------|--------------------|
| Modal `×` is keyboard-operable | ✗ — `generic` element, no tab stop | ✓ — `button "Close"` |
| Escape closes the modal | ✗ — no effect | ✓ — closes and returns focus to Checkout |
| Tab exits the modal | ✗ — cycles within 2 elements forever | n/a — Escape is the correct exit |
| Checkout completable keyboard-only | ✗ — permanently blocked in modal | ✓ — completes at `/confirmation/?fixed=1` |

**Classification:** The buggy modal is a **keyboard trap** (WCAG 2.1 SC 2.1.2 terminology): a user who enters the modal via Tab/Enter cannot leave it using any standard keyboard key. It is not an intentional modal containment, because there is no keyboard-operable exit control — Escape is suppressed and the close button is inaccessible. The fixed version resolves both issues.

---

## Screenshot

`k2-mcp-trap.png` — captured at press 11, showing the "Join the Coven" dialog open after Escape and Shift+Tab both failed to close it.

---

## What was not tested

- Space bar on the Checkout button (Enter was used; Space was not separately tested on that button).
- The gift-wrap checkbox toggle (Space/Enter on it) — not relevant to the trap path.
- The "Join" button inside the modal — pressing Enter on it was not tested; the purpose was to exit, not to submit.
- The "Remove Ghost Lantern" / "Remove Spirit Board" buttons — not activated (activating them would change cart state).
- Shift+Tab to navigate backward through the full page ring before the dialog opens.
- The `?fixed=1` dialog's Tab ring in full — after F7 Escape was pressed immediately; whether the Close button is in the Tab ring was not separately verified.
- Multiple browsers — Chromium only.
- Mobile/touch, screen readers, iframes, or WCAG conformance beyond the specific keyboard navigation behaviour observed here.

**This audit is a bounded keyboard navigation test, not a WCAG certification.**
