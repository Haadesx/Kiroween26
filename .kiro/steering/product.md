---
inclusion: always
---

<!-- v2: revised by Kiro (G-50, #112). -->

# TabQuest — product steering

Read `docs/KIRO_BRIEF.md` for the long form. This file is the part every change is measured against.

## What TabQuest is

TabQuest turns keyboard-only navigation into a visible haunted maze and finds exactly where a real
task gets stuck. The will-o'-wisp is the focused element, a haunted room is one DOM state, and a
corridor of tiles is that state's Tab ring.

## The problem it solves

axe, Lighthouse and Pa11y check markup, not journeys. No automated axe rule reliably detects
keyboard traps, and telling a trap apart from intentional modal containment needs behavioural
judgement. So a checkout can pass a static scan while a keyboard user cannot close a promo modal and
cannot buy anything.

## The four-step flow

1. **Define task** — a completion predicate (`Predicate` in `packages/core/src/types.ts`), never a
   rule list. Task files in `tasks/` are the examples; read them rather than trusting a copy here.
   Consumers write their own and run them through the CLI or the GitHub Action.
2. **Explore** — real Playwright keystrokes only: Tab, Shift+Tab, Enter, Space, Escape. Every focus
   position those keys actually reach becomes a node.
3. **Map the maze** — classify each reachable loop and dead end as `trap`, `blocked`,
   `intentional-loop`, `completed` or `focus-lost`.
4. **Replay + fix** — the trace replays step by step, the finding exports as a `@playwright/test`
   file that asserts the desired behaviour, and the same task completes keyboard-only after the fix.

## Differentiators (all five must be visible in the UI and the README)

1. A task-completion predicate instead of per-rule checks.
2. Bounded exploration across DOM state changes (modals opening and closing).
3. A classifier that separates traps from intentional modal loops.
4. Every finding exports as a deterministic Playwright test.
5. A nonvisual trace, so the audit is usable by the people it protects.

## Guardrails — verbatim from `docs/KIRO_BRIEF.md` §2. Never weaken one.

1. A bounded keyboard audit, **not** WCAG certification. The UI banner and README say so.
2. An intentional modal focus loop is **never** labeled a trap if Escape or a keyboard-operable
   close control exits it.
3. Every visual has a nonvisual equivalent, and TabQuest's own UI must pass TabQuest's own audit.
4. The hosted demo **replays traces recorded by real Playwright in CI**. Never fake live exploration
   in-browser (synthetic KeyboardEvents are untrusted and don't move focus). Live exploration is
   local via the CLI.
5. Out of scope: arbitrary-URL scanning from the hosted site (local CLI only), screen-reader
   semantics, multiple browsers, iframes in targets, and WCAG 2.4.11 (stretch goal only).

## The demo this serves (~2:45 video)

Cursed Checkout passes a static scan, a human tabs into the "Join the Coven" promo modal and Escape
does nothing; TabQuest names it a **trap** and shows the step that proves it; Haunted Settings'
correct native dialog shows a purple **warded circle** and zero traps; the Kiro fix turns red to
green and the checkout finishes keyboard-only.

## Wording that matters

- A finding is evidence, not an accusation: "Haunted: no keyboard exit", "a focus loop isn't a trap
  if you can leave".
- Never promise certification, a full audit, or coverage of a site TabQuest was not pointed at.
- A run that stopped at a bound is **inconclusive**: say "stopped at a bound, no verdict", never
  "clean" or "no trap found". The GitHub Action fails on it for that reason.
- The same bounded-audit disclaimer ships in the Action summary and the Kiro Power; keep it.
- Every number in the UI ("Step 9", "5 presses", "40 states") comes from the trace, never from a
  hard-coded string.
