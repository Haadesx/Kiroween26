# Bugfix Requirements Document — Cursed Checkout keyboard trap

## Introduction

`apps/fixtures/cursed-checkout/` is the fixture TabQuest exists to expose. It passes a static scan —
`apps/fixtures/tests/axe.e2e.ts` reports zero serious or critical violations on every fixture page —
because no rule in axe, Lighthouse or Pa11y detects a keyboard trap. The defect is behavioural:

- a keyboard user who opens the "Join the Coven" promo modal can never leave it;
- on the details step, the only control that places the order is unreachable without a mouse.

The same page also serves a corrected variant behind `?fixed=1`. `apps/fixtures/src/cursed-checkout/main.ts:9`
reads the flag and `main.ts:14-18` mounts either `mountCursed` or `mountFixed` into the same empty slots
(`apps/fixtures/cursed-checkout/index.html:107` `data-slot="place-order"`, `:127` `data-slot="promo-close"`),
so the two variants differ only in behaviour — the markup, styling and axe result are shared.

This document fixes that correction in writing, in three parts: what the page does today (**Current
Behavior (Defect)**), what `?fixed=1` must do (**Expected Behavior (Correct)**), and what must stay exactly as
it is so the demo can still show the trap (**Unchanged Behavior (Regression Prevention)**). `design.md`
covers how the fix is built and how TabQuest verifies it; `tasks.md` tracks what is done.

Scope: `apps/fixtures/src/cursed-checkout/{page.ts,cursed.ts,fixed.ts,main.ts}`, the checkout markup, and the
keyboard tests in `apps/fixtures/tests/`. Requirements below use the `Trace`, `TaskSpec` and `Predicate`
types from `packages/core/src/types.ts` (frozen) and the five keys `Tab`, `Shift+Tab`, `Enter`, `Space`,
`Escape`.

---

## Current Behavior (Defect)

### Requirement 1 — The promo modal swallows Escape

**User Story:** As a keyboard user, I press Escape to dismiss the promo that interrupted my checkout, and
nothing happens.

1. WHEN the promo modal is open and Escape is pressed anywhere in the document, THEN the keydown handler
   calls `preventDefault()` and returns without closing anything, so the modal stays visible
   (`apps/fixtures/src/cursed-checkout/cursed.ts:44-46`, asserted by `apps/fixtures/tests/cursed-trap.e2e.ts:42-43`
   after three Escape presses).
2. WHEN the user submits the form with a valid email, THEN the page shows the coven notice and keeps the
   modal open — succeeding at the only keyboard path is not a way out either
   (`cursed.ts:57-63` → `page.ts:63`, asserted by `cursed-trap.e2e.ts:55-81`).

### Requirement 2 — Tab and Shift+Tab are wrapped inside the modal

**User Story:** As a keyboard user, I try to Tab out of the modal and focus jumps back to its first control,
so the rest of the page (and the skip link) is unreachable.

1. WHEN the promo modal is open and Tab or Shift+Tab is pressed, THEN the handler prevents the browser's
   default focus move and calls `moveFocusWithin(dialog, ±1)`, which rotates focus through the dialog's own
   controls only (`cursed.ts:48-52` → `apps/fixtures/src/focus-loop.ts:24-38`).
2. WHEN ten Tabs, ten Shift+Tabs and three Escapes are pressed in sequence, THEN focus remains inside
   `[role="dialog"][aria-modal="true"]` for all 23 presses and never reaches `<body>`
   (`cursed-trap.e2e.ts:23-43`).

### Requirement 3 — The dismiss control is a non-focusable div

**User Story:** As a keyboard user, I can see the "×" that closes the modal, and I cannot reach it.

1. WHEN the promo is rendered on the cursed path, THEN its close control is a `<div class="close">` with no
   `role`, no accessible name and no `tabindex`, so `tabIndex` resolves to `-1` and it never takes focus
   (`cursed.ts:24-32`, asserted by `cursed-trap.e2e.ts:45-46`).

### Requirement 4 — "Place order" is a non-focusable div

**User Story:** As a keyboard user who somehow gets past the modal, the order can never be placed.

1. WHEN the details step is revealed, THEN the "Place order" control is a `<div class="fake-button">`, not a
   `<button>`, so it is visible but unreachable by Tab (`cursed.ts:67-75`, asserted by `cursed-trap.e2e.ts:95-98`).
2. WHEN Tab is pressed forty times across the whole page, THEN the "Place order" element never becomes the
   active element (`cursed-trap.e2e.ts:100-107`).

---

## Expected Behavior (Correct)

### Requirement 5 — Escape closes the promo and returns focus to its opener

**User Story:** As a keyboard user, Escape dismisses the promo and puts me back where I was, so I can carry
on with the checkout instead of hunting for focus.

1. WHEN the promo modal is open and Escape is pressed, THEN the promo is hidden and the details step is
   revealed (`apps/fixtures/src/cursed-checkout/fixed.ts:43-53` → `page.ts:44-47`).
2. WHEN the promo closes, THEN focus returns to the `#checkout` button that opened it
   (`fixed.ts:21-24`, asserted by `apps/fixtures/tests/cursed-fixed.e2e.ts:18-21`).
3. WHEN focus is restored, THEN it lands on a real control and never on `<body>`, so the next Tab continues
   from the opener rather than from the top of the document.

### Requirement 6 — The dismiss control is a real button in the tab ring

**User Story:** As a keyboard user, I can Tab to the close control and activate it with Enter or Space.

1. WHEN the promo is rendered on `?fixed=1`, THEN its close control is a `<button type="button">` with the
   accessible name "Close" (`aria-label` plus a decorative "×" glyph), inside
   `[data-slot="promo-close"]` (`fixed.ts:27-37`).
2. WHEN the close button is activated with Enter or Space, THEN the promo closes and the same focus
   restoration as Requirement 5 applies (`fixed.ts:34-36`).
3. WHEN the fixed page is queried by role, THEN `getByRole('button', { name: /close/i })` resolves to it,
   so the control is exposed to assistive technology and to TabQuest's own selector ladder
   (`cursed-fixed.e2e.ts:16`).

### Requirement 7 — Tab containment is kept, and it is now escapable

**User Story:** As a keyboard user, Tab still stays inside the modal while it is open — a modal that leaks
focus is its own bug — but Escape and the close button are now real exits.

1. WHEN the promo is open on `?fixed=1`, THEN Tab and Shift+Tab still rotate focus inside the dialog
   (`fixed.ts:54-58`), so the fix changes escapability only, not containment.

### Requirement 8 — "Place order" is a real button

**User Story:** As a keyboard user, I can Tab to "Place order", press Space, and reach the confirmation page.

1. WHEN the details step is revealed on `?fixed=1`, THEN "Place order" is a `<button type="button">` inside
   `[data-slot="place-order"]`, so it enters the tab ring (`fixed.ts:70-79`).
2. WHEN "Place order" is activated with Space or Enter, THEN the browser navigates to
   `./confirmation/?fixed=1` (`fixed.ts:76-78`).
3. WHEN the confirmation page loads, THEN the heading "Order placed"
   (`apps/fixtures/cursed-checkout/confirmation/index.html:24`) is visible, which satisfies the task
   predicate in `tasks/cursed-checkout-fixed.task.json` and makes the run `completed` (AT3).

### Requirement 9 — The whole checkout completes with the keyboard alone

**User Story:** As a judge, I can finish the purchase using only Tab, Shift+Tab, Enter, Space and Escape, with
no pointer input anywhere in the run.

1. WHEN the fixed checkout is driven by Tab/Shift+Tab/Enter/Space/Escape only, THEN the flow opens the promo,
   closes it with Escape, tabs to "Place order", activates it with Space and lands on "Order placed"
   (`cursed-fixed.e2e.ts:4-29`).
2. WHEN the fixed task is explored by `tabquest explore`, THEN the trace classifies as `completed` with zero
   `trap` and zero `blocked` findings and `stats.truncated` false (AT3, `config` in
   `tasks/cursed-checkout-fixed.task.json`).
3. WHEN the run stops on a bound, THEN the trace reports `truncated` and no `trap` claim is made from it —
   an incomplete exploration is not proof that no trap exists.

### Requirement 10 — Submitting a valid email closes the promo

**User Story:** As a keyboard user who fills in the form, a good address should let me through rather than
show me a notice.

1. WHEN the promo form is submitted with a valid email on `?fixed=1`, THEN the promo closes and focus returns
   to `#checkout` (`fixed.ts:61-68`).
2. WHEN the form is submitted with an invalid or empty email, THEN the inline error is shown, marked with
   `aria-invalid` and `aria-describedby`, and focus stays on the field (`page.ts:53-60`, `fixed.ts:67`).

---

## Unchanged Behavior (Regression Prevention)

### Requirement 11 — The cursed path stays cursed

**User Story:** As a demo author, the default page must keep failing exactly as recorded, or there is nothing
for TabQuest to find.

1. WHEN `/cursed-checkout/` is loaded without `?fixed=1`, THEN `mountCursed` still runs and every defect in
   Requirements 1–4 still reproduces (`main.ts:14-18`, `cursed.ts` unmodified, `cursed-trap.e2e.ts` still passes).

### Requirement 12 — The page stays axe clean

**User Story:** As a reviewer, both variants must keep passing a static scan, because that is the claim the
demo makes: axe finds nothing wrong while a keyboard user is stuck.

1. WHEN either variant (or its confirmation page) is analysed with axe at wcag2a/wcag2aa, THEN serious and
   critical violations remain zero (`apps/fixtures/tests/axe.e2e.ts:13-19`).

### Requirement 13 — Layout and markup are unchanged

**User Story:** As a viewer, the fix must be invisible in a still screenshot: same elements, same positions,
only the behaviour changes.

1. WHEN the two variants are compared, THEN they render the same markup slots, the same CSS classes and the
   same visible content; the close glyph is still "×" and "Place order" still reads "Place order"
   (`index.html:107,127`, `fixed.ts:33,75`).
2. WHEN the page loads, THEN the promo stays hidden until "Checkout" is activated
   (`index.html:116`, `page.ts:38-41`).

### Requirement 14 — The trap remains reproducible and deterministic

**User Story:** As the explorer, the cursed page must yield the same focus sequence on every run, so the
finding is evidence rather than a one-off.

1. WHEN the cursed page is driven twice in two fresh browser contexts, THEN the 25 recorded focus steps are
   identical (`cursed-trap.e2e.ts:110-132`).
