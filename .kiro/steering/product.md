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
4. **Replay + fix** — the trace replays step by step; `tabquest codegen` emits a runnable
   `@playwright/test` file for the supported finding kinds (dialog traps and completed goals), and
   the same task completes keyboard-only after the fix.

## Differentiators (all five must be visible in the UI and the README)

1. A task-completion predicate instead of per-rule checks.
2. Bounded exploration across DOM state changes (modals opening and closing).
3. A classifier that separates traps from intentional modal loops.
4. Supported findings (dialog traps, completed goals) export as deterministic Playwright tests.
   Do not say "every finding exports a test".
5. A nonvisual trace, so the audit is usable by the people it protects.

## What counts as a trap

**Ships today:** the canonical GOAL.md Decision (2026-12-02, "Trap definition"). Rings are SCCs
over Tab/Shift+Tab; a ring is a `trap` only if the graph is not truncated, it is not the page's
top-level ring, it has no qualifying exit (Escape, or Enter/Space on a button or link), and no path
from it reaches start, the top-level ring or a goal.

**Proposed — pending [#108](https://github.com/Haadesx/Kiroween26/pull/108), not shipped:** in an
untruncated audit, a reachable Tab/Shift+Tab cycle through a control is a trap if no tested-key
path reaches the goal or an observed page-level Tab boundary. An intentional modal exit must give a
route to recovery or the goal without returning to the ring. A blur to body or a state change can
still leave focus confined, so neither counts as an exit by itself. Use this wording only once #108
lands and its Decision replaces the one above.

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
correct native dialog shows a purple **warded circle** and zero traps; the fix turns red to green
and the checkout finishes keyboard-only.

The current `?fixed=1` checkout is DeepSeek-authored (documented in #102). Call a replay or fix
"Kiro's" only where Kiro evidence for it exists (G-32/G-39 recording, a `Built-With: kiro-*`
commit and its KIRO_LOG row).

## Wording that matters

- A finding is evidence, not an accusation: "Haunted: no keyboard exit", "a focus loop isn't a trap
  if you can leave".
- Never promise certification, a full audit, or coverage of a site TabQuest was not pointed at.
- A run that stopped at a bound is **inconclusive**: say "stopped at a bound, no verdict", never
  "clean" or "no trap found". The CLI exits 3 for a truncated run with no trap or blocked finding
  (#109, landed), and the Action maps exit 3 to a failure (#110, landed). Callers must still read
  `stats.truncated`.
- The same bounded-audit disclaimer ships in the Action summary and the Kiro Power; keep it.
- Every number in the UI ("Step 9", "5 presses", "40 states") comes from the trace, never from a
  hard-coded string.
