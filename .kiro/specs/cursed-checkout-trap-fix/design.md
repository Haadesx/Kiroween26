# Design Document — Cursed Checkout keyboard trap fix

## Overview

The Cursed Checkout is one HTML page with two behaviour profiles. `?fixed=1` selects the corrected
profile; everything else about the page is shared, so the difference between "a keyboard user is stuck"
and "a keyboard user finishes the purchase" is exactly the diff between two small modules.

The fix is already implemented on `dev` (`apps/fixtures/src/cursed-checkout/fixed.ts`, merged with
`5846727` and adjusted in `c5ef0e8` as part of the fixtures item G-10). This document records the design
so the change is reviewable as a unit, and so the verification that closes the bugfix (AT3, AT5, the Kiro
hook) has something concrete to check against. `bugfix.md` states the required behaviour; `tasks.md`
tracks what is done.

The trap itself is deliberate. `cursed.ts` is the fixture, not a bug to be tidied up.

## The `?fixed=1` switch

```
apps/fixtures/cursed-checkout/index.html
  <div data-slot="promo-close"></div>          ← empty slot, line 127
  <div class="details-actions" data-slot="place-order"></div>   ← empty slot, line 107

apps/fixtures/src/cursed-checkout/main.ts
  :9   const isFixed = new URLSearchParams(location.search).get('fixed') === '1'
  :11  const page = readCursedPage()           ← identical element refs for both profiles
  :12  wireCart(page)                          ← shared, already correct (real Remove buttons)
  :14  if (isFixed) mountFixed(page) else mountCursed(page)
```

Three properties fall out of this arrangement and all three are load-bearing:

1. **The markup cannot drift between profiles.** Both branches build their controls into the same empty
   slots, from the same `CursedPage` reference set (`page.ts:6-36`). There is no second HTML file to keep
   in sync, so "the fixed page looks the same" is structural, not a promise.
2. **The axe result cannot differ.** `apps/fixtures/tests/axe.e2e.ts:13-19` scans both URLs and expects zero
   serious/critical violations. That is the point of the fixture: a static scan is blind to both defects.
3. **The diff is behavioural.** `cursed.ts` and `fixed.ts` export one function each and share `page.ts`;
   a reviewer reads two files side by side and sees four changes, not a rewrite.

`main.ts:12` runs `wireCart` before either mount, because the cart is correct on both profiles — Remove is
already a real `<button>` and `page.ts:72-92` moves focus to the next Remove button (or to Checkout) after a
removal. The demo must not imply the whole shop is broken.

## What the fix changes

### 1. The dismiss control becomes a real button

Cursed: `cursed.ts:24-32` creates a `<div class="close">` with an id and a click handler. No role, no name,
no tab stop — mouse-only.

Fixed: `fixed.ts:27-37` creates `<button type="button" class="close" id="promo-close" aria-label="Close">×</button>`.

- `type="button"` keeps it out of the form's submit path; the promo's `<form>` is a sibling, and an
  untyped button inside a form is a submit button.
- The accessible name is `aria-label="Close"`, not the "×" glyph: a screen reader should say "Close", and
  tests should query by role and name (`cursed-fixed.e2e.ts:16`) rather than by a glyph that a font change
  can replace.
- The visible glyph stays identical to the cursed variant, so a screenshot cannot tell the two apart.
- Same `id`/`data-testid` on both profiles, so a test that locates the close control works on both — which
  is what makes "this control is not focusable" (cursed) and "this control is focusable" (fixed) a
  like-for-like comparison.

### 2. Escape closes, and focus returns to the opener

Cursed: `cursed.ts:44-46` — `preventDefault()` then `return`. The modal is not touched.

Fixed: `fixed.ts:47-53` — `preventDefault()` then `closeAndRestoreFocus(page)`.

`closeAndRestoreFocus` (`fixed.ts:21-24`) is `closePromo(page)` followed by `page.checkout.focus()`.
`closePromo` (`page.ts:44-47`) is shared: it hides the promo and reveals the details step, so both profiles
agree on what "closed" reveals.

Why restore focus to `#checkout` specifically: it is the only control that opens the promo, so it is
always the opener on this page. Leaving focus on the hidden dialog (or dropping it to `<body>`) would make
the next Tab start from the top of the document, which is the same experience the trap gives — the fix
would be half a fix. The behaviour is asserted directly at `cursed-fixed.e2e.ts:18-21`.

The `preventDefault()` is kept on purpose. In a plain `div` modal the default for Escape is nothing, but if
the promo is ever swapped for a native `<dialog>`, an unhandled default would close it a second time and
the handler would double-restore focus.

### 3. Tab still wraps inside the dialog

`fixed.ts:54-58` keeps `moveFocusWithin(page.dialog, ±1)` on Tab/Shift+Tab. Containment is not the defect;
escapability is. A modal that leaks focus into the page behind it is a separate bug, and removing the wrap
would also change the focus sequence the golden traces record. The fix is therefore one-way: same
containment, two working exits (Escape and the close button).

### 4. Valid email closes the promo

Cursed: `cursed.ts:57-63` — a valid address gets `showCovenNotice`, which keeps the modal open and refocuses
the field. Even succeeding at the form is not an exit.

Fixed: `fixed.ts:61-68` — a valid address closes the modal through the same `closeAndRestoreFocus`; an
invalid one still gets the inline error (`page.ts:54-60`), with `aria-invalid` and `aria-describedby` set
before focus returns to the field.

### 5. "Place order" becomes a real button

Cursed: `cursed.ts:67-75` — `<div class="fake-button">`, click-only, `tabIndex` −1.

Fixed: `fixed.ts:70-79` — `<button type="button" class="button button--primary">`, which navigates to
`./confirmation/?fixed=1` on activation (`fixed.ts:76-78`).

The URL is relative and carries the flag, so the confirmation page is reachable from a sub-path deploy
(`/Kiroween26/fixtures/cursed-checkout/`) without a base-path prefix, and the fixed profile stays fixed
end to end. The class names differ from the cursed variant (`fake-button` at `apps/fixtures/src/styles/shop.css:50` vs `button button--primary` at
`apps/fixtures/src/styles/base.css:155-177`). The fake style exists precisely so the cursed page can look
like a real button while not being one; the fixed profile uses the real one.

## Components and interfaces

| Module                      | Exports                                                                                                      | Responsibility                                                             |
| --------------------------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| `cursed-checkout/page.ts`   | `readCursedPage`, `openPromo`, `closePromo`, `emailIsValid`, `showEmailError`, `showCovenNotice`, `wireCart` | Shared element refs and shared behaviour; contains no per-profile decision |
| `cursed-checkout/cursed.ts` | `mountCursed(page: CursedPage)`                                                                              | The deliberate defects: swallowed Escape, div close, div Place order       |
| `cursed-checkout/fixed.ts`  | `mountFixed(page: CursedPage)`                                                                               | The corrected versions of exactly those four things                        |
| `focus-loop.ts`             | `focusablesWithin`, `moveFocusWithin`                                                                        | Markup-agnostic Tab rotation; policy lives in the two mount functions      |
| `cursed-checkout/main.ts`   | module side effect                                                                                           | Reads the flag, wires the cart, picks a mount function                     |

Both mount functions return `void` and mutate the page; there is no framework and no state container, so
`CursedPage` (the element reference set) _is_ the interface.

## Data models

`CursedPage` (`page.ts:6-18`) holds the ten element references both profiles use. Two of them are slots —
`closeSlot` = `[data-slot="promo-close"]` and `placeOrderSlot` = `[data-slot="place-order"]` — which is why
the same HTML serves both profiles: each mount function fills its own controls into an empty container.

The page's only other state is visibility: `#promo` (hidden until Checkout, `index.html:116`) and `#details`
(hidden until the promo closes, `page.ts:44-47`). Focus is the third and most important piece of state, and
it is owned by the browser, never mirrored in a variable.

## Correctness properties

- **P1 — Escape always exits.** With the promo open, any Escape keydown while the profile is fixed hides
  the promo. No path returns early without closing.
- **P2 — Focus is never left on nothing.** After any close (Escape, close button, valid submit), the active
  element is `#checkout`, not `<body>` and not a hidden dialog.
- **P3 — The trap is untouched.** With `?fixed=1` absent, the profile is byte-for-byte the module
  `cursed.ts` describes: no conditional is added to it, and its four defects remain the four defects
  `bugfix.md` lists.
- **P4 — Nothing new is focusable except the two fixed controls.** The fixed profile adds exactly two tab
  stops relative to the cursed one (the close button and Place order) and removes none.
- **P5 — Markup parity.** Both profiles live on the same `index.html`; no element exists in one and not the
  other beyond what the two mount functions insert into the same slots.

## How TabQuest verifies the fix

**AT3 — exploration says `completed`.** `tasks/cursed-checkout-fixed.task.json` targets
`/cursed-checkout/?fixed=1` with `goal.textVisible: "Order placed"` and the five keys.
`tabquest explore tasks/cursed-checkout-fixed.task.json --base http://localhost:4173` must classify the run
`completed` with zero `trap` and zero `blocked` findings and `stats.truncated === false`. 4173 is only the
conventional manual preview port — the task's `startUrl` is a path, so any free port works (`--base
http://localhost:<port>`), and the fixtures e2e suite uses 4273 by default (`E2E_FIXTURES_PORT` overrides it).
On a busy machine 4173 is often taken: on 2026-12-02 another agent held it, so these numbers were taken with
my own build on 4275. This is the same predicate that fails on the cursed URL, which is
what makes the pair a before/after rather than two unrelated pages.

On the cursed URL the promo's ring is a `trap` under the canonical definition in `GOAL.md` → Decisions,
2026-12-02 — trap definition (canonical): the run is not truncated, the ring is not the page's top-level
ring, and it has no qualifying exit (Escape is swallowed, the close control is not a button or link) and no
path to the goal.

Status, first hand on `dev` `823f04a` (2026-12-02, my own fixtures build previewed on 4275):
`tabquest explore tasks/cursed-checkout-fixed.task.json --base http://localhost:4275` produced `completed`
in **7 key presses** with **no `trap` and no `blocked`** finding — 17 macro states, 80 nodes, 1701 presses,
7 findings (5 `intentional-loop`, 1 `completed`, 1 `focus-lost`) — but it stopped on the 90 s bound
(`stats.truncated: true`, 90009 ms). The "no trap" half of AT3 is therefore observed and the "not truncated"
half is not, and a truncated run cannot prove the absence of a trap. AT3 stays open until the fixed task's
bounds are raised or the task is narrowed. Three independent runs agree: `wp5-cli` (17 macro states, 83
nodes, 1846 presses) and my earlier run on `ebcf270` (81 nodes, 1828 presses) each hit the same 90 s bound,
so it is the page, not one machine. The node and press counts differ between them precisely because a run
that stops on a clock bound cuts exploration at a different point each time — one more reason the AT4 golden
trace has to be untruncated, not merely bounded. Note what the bound does and does not threaten: `completed`
lands at 7 keys while the bound is only reached at 17 macro states, so the demo's keyboard path exists well
before the clock runs out. The truncation makes the run incomplete, not the completion doubtful.

**AT5 — the exported spec goes red then green.** `tabquest codegen <trace>.trace.json --out <dir>`
writes a `@playwright/test` file from the cursing run whose trap test requires a keyboard exit. Run it with
`TABQUEST_TASK_URL=http://localhost:4173/cursed-checkout/` and it fails; run it with `…?fixed=1` and it
passes. The same file, one environment variable — that is the red→green proof, and it is the reason the
fixed branch keeps the cursed branch's ids and accessible names. Today the generated file carries one test
per trap finding, so the four duplicate "Join the Coven" routes become four tests
(`… Escape (2)(3)(4)`), each red on the cursed URL and green on `?fixed=1`; the red→green story holds either
way and the count drops to one when `classify()` dedupes (tasks.md 6.4).

**Keyboard e2e.** `apps/fixtures/tests/cursed-fixed.e2e.ts:4-29` presses only Tab, Enter, Escape and Space:
Checkout → dialog → Escape → focus back on Checkout → Tab to Place order → Space → "Order placed". No
pointer input anywhere in the file, so a mouse-only regression cannot pass.

**Static scan parity.** `apps/fixtures/tests/axe.e2e.ts:13-19` keeps both profiles at zero serious/critical
violations. If a future change fixes the trap by adding `role="button"` and `tabindex="0"` to the cursed
`div`s, the trap disappears and this suite will not notice — `cursed-trap.e2e.ts` is the guard for that, and
it asserts the defects exist (`:23-43` containment, `:45-46` non-focusable close, `:95-98` non-button
Place order).

**The Kiro hook.** `.kiro/hooks/fixture-replay.json` fires on any save under `apps/fixtures/` and runs
`pnpm -s tabquest replay traces/golden --fail-on-diff`. Once G-23 records the golden traces, an edit that
moves a focus stop on the fixed page makes the hook fail instead of silently invalidating the trace the
demo replays. The hook checks the page, the trace is the evidence.

**Determinism.** `cursed-trap.e2e.ts:110-132` drives the cursed page twice in two fresh contexts and requires
the 25 focus steps to be identical, so the trap finding AT1 rests on is reproducible.

## Error handling

The profile has no error states of its own: a navigation that fails surfaces as a browser error page, and
the only "error" the page shows is the inline email message, which is a normal form state, not a failure.
`readCursedPage` uses `byId`/`slot` (`apps/fixtures/src/dom.ts`), which throw when an element is missing —
loudly, at mount, rather than silently wiring a handler to `null`. That is deliberate: a missing slot means
the HTML and the module disagree, and the fixture should fail immediately.

## The red → green demo moment

1. `tabquest explore tasks/cursed-checkout.task.json --base http://localhost:4173` → AT1 wants exactly one
   `trap`, container "Join the Coven", plus the `blocked` on Place order. On `dev` `823f04a` the run takes
   38 s, is not truncated (8 macro states, 32 nodes, 623 presses) and reports 5 findings: 4 `trap`, all of
   them the same "Join the Coven" ring counted once per state, plus 1 `blocked`. The three page-level traps
   that `ebcf270` reported are gone (`3414b16`), so only the deduplication is left before "exactly one trap"
   is literally true — recorded here because the demo script depends on it. The dialog trap's own replay is
   5 keys: Shift+Tab, Shift+Tab, Enter, Enter, Enter.
2. The maze UI replays the same trace; the wisp circles the promo's three controls and never leaves.
3. `tabquest codegen` on that trace, run against the cursed URL → red.
4. Same spec, `TABQUEST_TASK_URL=…?fixed=1` → green; the browser finishes on "Order placed", keyboard only.

## Risks and open edges

- `traces/golden/` does not exist until G-23 records it, so the hook currently has nothing to replay; the
  validator (`scripts/check-hooks.mjs`) warns about that instead of failing.
- AT3 and AT5 depend on G-20/G-21 code that is not on `dev` yet. Until then the keyboard e2e is the
  evidence, and this document should not be read as claiming the explorer already produced a trace for the
  fixed task.
- The fixed branch is not the "real" fix for the cursed page: it is a second profile. The cursed page stays
  broken on purpose (P3), because the product steering (`.kiro/steering/product.md`, "the Kiro fix turns red to
  green") and `bugfix.md` Requirement 11 both require the default page to keep failing.
