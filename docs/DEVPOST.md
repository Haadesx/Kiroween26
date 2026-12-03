# TabQuest — find where keyboard users get lost, before they do

**Kiroween 2026 · Costume Contest**
Repo: <https://github.com/Haadesx/Kiroween26> · Demo: <https://haadesx.github.io/Kiroween26/>

> Bounded keyboard audit — not a WCAG certification.

## Inspiration

The tools we reached for check the wrong layer. axe reads the markup and tells you the page is fine; it never presses
Tab. So we built the shop we were afraid of: a potion store with a "Join the Coven" promo that wraps Tab inside itself,
swallows Escape and offers a mouse-only "×" to close. The axe WCAG A/AA checks we run report zero serious or critical
issues on it. A keyboard user cannot leave the modal, and if they somehow did, "Place order" is a `<div>` — so they
cannot buy anything either. That gap is the whole product: automation tests rules, not journeys.

The Costume Contest framing came second, and honestly it helped. A keyboard trap _is_ a haunted room: you keep walking,
the corridor loops, and there is no door. Drawing it that way made the abstract graph legible to people who will never
read a trace file.

## What it does

TabQuest takes a task — a start URL plus a goal such as "the text _Order placed_ is visible" — and audits it with real
keystrokes: Tab, Shift+Tab, Enter, Space and Escape, nothing else, no mouse. It records every focus position, builds a
graph of where each key sends you, and reports what it finds:

- **trap** — a focus ring from which no tested key path reaches the goal or the page itself;
- **intentional-loop** — a named modal that loops, but where Escape, or Enter/Space on a button or link, gives a route
  back to the page or the goal without re-entering the ring. Never reported as a trap;
- **blocked** — the goal is unreachable and the graph is complete; the report says how many focus positions the tested
  keys reached, and notes when a widget it reached (a radio group, tabs) may need arrow keys;
- **completed** — with the shortest key replay that gets there;
- **focus-lost** — a warning when focus falls back to `<body>` after the page changes.

A run can also be **inconclusive**: when the search was cut short (a bound, a shadow-DOM or iframe boundary, or a route
it could not test from every way it arrived), TabQuest does not issue a trap verdict. The CLI exits 3 for a cut-short
run with no trap or blocked finding; a recorded trap or blocked finding still exits 1.

The web UI replays a recorded trace as a haunted maze of rooms and corridors: a will-o'-the-wisp marks the current focus,
a trap is a blood-red room with a "No keyboard exit" sigil, an escapable loop is a purple ward, a blocked goal is a
tombstone. Everything the maze shows is also a text trace ("Escape → focus stays on 'Email' textbox in dialog
'Join the Coven'"), announced in a live region, with the same information available to a screen reader.

The build also adds the demo furniture: a "For judges: 60-second tour" disclosure, an **Export test** button that
downloads the Playwright spec generated for the bundled trace, and a **Possess the wisp** panel that embeds the shop in
an iframe so a visitor can watch their own keyboard trail — "your path, not an audit" — build up live, with a
documented way out: two Escape presses, the second one handled by the demo instead of the shop. The CLI generates
Playwright tests for supported dialog traps (the Escape route, and the close-control route when the trace found one)
and for completed goals. Each trace retains the full findings, so the report is complete even where the generator does
not synthesise a test.

The repository root is also a composite GitHub Action: point it at your own task files and a preview URL and it fails
the check on a trap or blocked finding by default, and also on an inconclusive run, uploading the trace and the
generated Playwright test. It was built from a Kiro spec and dogfooded on our own fixtures (`docs/ACTION.md`).

## How we built it

A pnpm monorepo in TypeScript, Node 22:

- `apps/fixtures` — three static Vite pages: the cursed checkout, the same page with `?fixed=1`, and a correctly built
  native `<dialog>` settings page. The axe WCAG A/AA checks we run report zero serious or critical issues on all three,
  which is the point.
- `packages/explorer` — the recorder, the two-level bounded explorer, the trace writer and the code generator.
- `packages/core` — the graph/classifier core: state hashing, Tarjan SCCs, classification, predicates, shortest replay.
  Property-based tests with fast-check at 200 runs per property.
- `packages/cli` — `tabquest explore | replay | codegen`.
- `apps/web` — React 19 + SVG: task picker, maze, nonvisual trace, replay controls, findings.

The explorer is the interesting part. Keystrokes change the DOM (a modal opens, a step appears), so a single "focus
ring" is not enough: we treat each DOM signature — URL, open dialogs, expanded widgets, the ordered focusable ring — as
a _macro state_, walk the Tab ring inside it, and then, for every ring position and every key that mutates state, open
a fresh browser context, replay the shortest deterministic prefix, press the key and record where focus landed. That is
bounded at 40 macro states, 80 ring positions, depth 25 and 90 seconds per task, and the trace records when a bound was
hit.

Classification is where the judgement lives. Rings are SCCs over Tab/Shift+Tab edges, but escape is judged by
reachability over edges of _all_ keys. The page itself is evidenced by an observed Tab or Shift+Tab from a control
outside any modal onto `<body>`; a ring is a trap only when no tested key path reaches that, or the goal. Merely leaving
the dialog is not enough: an Escape that only blurs to `<body>` while the dialog stays open, then Tabs straight back in,
is still a trap. And when a would-be trap reaches the same `<body>` position through several Enter, Space or Escape
arrivals and an allowed Tab direction was left untested after one of them, the run is inconclusive rather than a trap:
an incomplete graph is not evidence of a prison.

Determinism was a design constraint, not an afterthought: the recorder stabilises with two `requestAnimationFrame` ticks
and never sleeps, CI validates the checked-in traces against the JSON schema, and `tabquest replay --fail-on-diff`
re-runs a trace and compares node IDs, keyed edges, findings and indexed steps, ignoring timings and other volatile
data such as press counts. The hosted demo is a static site that replays traces recorded by CI; we never fake
exploration in the browser, because synthetic `KeyboardEvent`s do not move focus.

## Challenges

**Trap versus intentional loop.** Our first classifier called every closed focus component a trap, which flagged a
perfectly good modal. Fixing it meant separating "the ring" (Tab edges) from "the exit" (all keys) and adding the
truncation rule, encoded as property-based tests.

**Then we attacked it.** With the demo working, we pointed an adversarial reviewer at the classifier with pages built to
break it. It found false traps on ordinary pages (a link to a page with no way back, a single-page-app view swap) and
missed real ones (a modal that opens on page load, a cookie bar the first Tab lands in, an Escape that only blurs focus).
The rewrite decides traps by reachability instead of "did any key change focus", and went through four rounds of
independent verification against 27+ hand-built pages before it merged — each round finding a narrower case, until the
explorer learned that when it cannot be sure, it should say "inconclusive" rather than accuse a page.

**Fixtures that fail the journey but pass the scan.** We had to write deliberately broken pages that no static rule
would flag: a `<div>` with a click handler, a keydown wrapper, an Escape handler that only calls `preventDefault`. They
also had to be plausible shops, with hand-drawn CSS ornaments and AA contrast, so the demo does not look like a test
page.

**Bounded search over state-changing keys.** Pressing Escape mid-modal can leave you in a new macro state; re-opening a
dialog can create cycles. Every probe needs a fresh context and an exact replay of the prefix, or the results drift.
Keeping that deterministic under a 90-second budget took more care than the graph algorithms.

## Accomplishments

- The audit as measured on our own fixtures, in the CI recordings: the Cursed Checkout yields **exactly one trap**
  (container "Join the Coven") in an untruncated audit, and the trap is reproduced by a two-key replay; the fixed
  page **completes with the keyboard alone** — a seven-key replay — with an untruncated
  trace; Haunted Settings is an **intentional loop plus a completion**, never a trap.
- A classifier that distinguishes a keyboard trap from a correctly built modal, with property-based tests for the
  properties that distinguish them.
- Three themed fixtures that pass the axe checks and still trap, block or complete a real journey.
- A trace format with a JSON schema, deterministic replay and diffing.
- Nonvisual parity: every visual state has a text equivalent, the axe WCAG A/AA checks we run on our own UI report zero
  serious or critical issues in both themes, and TabQuest audits its own UI in CI.
- A static demo that needs no backend, on free hosting, with no tracking.

## What we learned

Static accessibility tooling is necessary and insufficient. The failures that hurt most are behavioural and
state-dependent: a modal that traps, a button that is a `<div>`, a focus ring that loses focus to `<body>` when it
closes. None of those are markup shapes; all of them are reachable by pressing keys in a loop, which is exactly what a
bounded explorer does well.

We also learned to be suspicious of our own output. A tool that reports traps needs a definition sharp enough to be
falsifiable — "no edge leaves the component" was not, and produced a false positive on a correct dialog on the first
run. "Any key that moves focus is an exit" was not either, and our own adversarial review proved it.

## What's next

- Firefox and WebKit runs, since tab order and dialog focus differ at the edges.
- Exploring inside iframes and shadow DOM; today those runs are reported as inconclusive rather than guessed.
- Journeys that require arrow keys (radio groups, tabs, menus), which the five-key model cannot complete.
- More goal predicates — element visibility and ARIA state — alongside today's text, URL, focused role/name and
  `all`/`any` composition.
- Recording a "before/after" pair per fix and treating the red-to-green transition as the regression signal.

## Built with

TypeScript, Node 22, pnpm, Vite, React 19, SVG, Playwright, Vitest, fast-check, axe-core, GitHub Actions, GitHub Pages.

## How this was made (tooling, stated plainly)

A two-person team, each running several coding agents. Claude Code (Opus) orchestrated, integrated and reviewed; OpenCode
workers on DeepSeek V4.1 Flash implemented most of the code from written briefs. Codex acted as senior engineer and
independent reviewer: it designed the two-level explorer and the determinism and acceptance criteria, and wrote the
follow-up fixes, including the reachability classifier. The initial Kiro steering files and specs in `.kiro/` were
written by DeepSeek workers in Kiro's formats; Kiro itself made the logged revisions and wrote the later specs. Both
teammates ran Kiro on the same Builder ID: the teammate on his machine, and Hades in Kiro CLI 3.8.1.

What Kiro did, from the TL;DR of `docs/KIRO_WRITEUP.md`:

| Kiro surface | What Kiro did | Evidence |
|---|---|---|
| Spec-driven development | Built `backwards-wisp` spec-first (spec, review, revision, tasks) and wrote the later specs | `.kiro/specs/`, PR #75 |
| Property-based testing | Ten numbered focus-order detector properties (fast-check, 200 runs), an independent property suite for the classifier, and a 78-test web hardening pass with mutation checks | `apps/web/src/trace/backwardsFocus.test.ts`, `packages/core/src/kiro-properties.test.ts`, `.kiro/specs/web-test-hardening/` |
| MCP | `kiro-cli` drove a real browser through the Playwright MCP, keyboard only, and got trapped in the shop | `docs/kiro-evidence/k2-mcp-transcript.md`, `docs/kiro-evidence/k2-mcp-trap.png` |
| Custom agents | Built four custom agents: `trap-hunter` walked Haunted Settings and cross-checked the explorer, `provenance-auditor` audits the log, `a11y-reviewer` reviewed our redesign (Kiro fixed all four should-fix items, #160), `trap-fix-runner` ran the bugfix spec | `.kiro/agents/`, `docs/kiro-evidence/g39-trap-hunter.md`, `docs/kiro-evidence/g54-a11y-reviews.md` |
| Hooks | Wrote or fixed seven hooks across six files, including a Stop hook for provenance, and made their matchers fire on Windows. A real replay showed the fixture hook could never pass (the cursed golden is a trap by design), so Kiro added `replay --diff-only` spec-first. Then the bugfix spec ran red to green in Kiro CLI: on each save of the fixed checkout the hook exited 0, then 1 (`DIFFERENT`) with the Escape route removed, then 0 after Kiro rewrote it from the spec | `.kiro/hooks/`, `docs/kiro-evidence/g39-hooks-windows.md`, `docs/kiro-evidence/g32-hook-red-green.md` (PR #163) |
| Powers | Built the `tabquest-keyboard-audit` power and its CI skill, published in this repository, verified to activate from a fresh folder | `powers/tabquest-keyboard-audit/`, `docs/kiro-evidence/g47-power-activation.md`, PR #84 |
| Steering | Revised the steering from real sessions | `.kiro/steering/` |
| Kiro Crew | Built the TabQuest Patrol Crew app and ran a manual audit of the deployed Cursed Checkout inside Kiro Crew | https://github.com/MuditxGarg/tabquest-patrol, `docs/kiro-evidence/g55-crew-patrol-log.jpg` |
| Spec to shipped tool | Built the reusable GitHub Action from a Kiro spec; its first real runner caught a bug that Kiro fixed | `action.yml`, `.kiro/specs/github-action/`, PR #95 |

`docs/KIRO_LOG.md` is the canonical record of work done inside Kiro. It lists only sessions that really happened, with
session ids where they were recorded, and every row pins a commit that declares Kiro in its `Built-With:` trailer.
`scripts/check-provenance.mjs` cross-references the log against those commits and reports 0 failures; older commits
without a parseable trailer block are listed as warnings, not hidden. The full account, with every claim tied to a file
or PR, is `docs/KIRO_WRITEUP.md`.
