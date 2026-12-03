# TabQuest — find where keyboard users get lost, before they do

**Kiroween 2026 · Costume Contest**
Repo: <https://github.com/Haadesx/Kiroween26> · Demo: <https://haadesx.github.io/Kiroween26/>

> Bounded keyboard audit — not a WCAG certification.

## Inspiration

The tools we reached for check the wrong layer. axe reads the markup and tells you the page is fine; it never presses Tab. So we built the shop we were afraid of: a potion store with a "Join the
Coven" promo that wraps Tab inside itself, swallows Escape and offers a mouse-only "×" to close. It passes axe with zero serious or critical violations on load. A keyboard user cannot leave the modal, and if they somehow did, "Place order" is a `<div>` — so
they cannot buy anything either. That gap is the whole product: automation tests rules, not journeys.

The Costume Contest framing came second, and honestly it helped. A keyboard trap _is_ a haunted room: you keep walking,
the corridor loops, and there is no door. Drawing it that way made the abstract graph legible to people who will never
read a trace file.

## What it does

TabQuest takes a task — a start URL plus a completion predicate such as "the text _Order placed_ is visible" — and
audits it with real keystrokes: Tab, Shift+Tab, Enter, Space and Escape, nothing else, no mouse. It records every focus
position, builds a graph of where each key sends you, and classifies what it finds:

- **trap** — a focus ring from which no tested key reaches the goal or the page itself;
- **intentional-loop** — a modal that loops correctly, with a real way out (Escape, or a focusable close control) that
  actually takes focus out of the dialog. Never reported as a trap;
- **blocked** — the goal is unreachable and the graph is complete; the report says how many focus positions the tested
  keys reached, and notes when a widget it reached (a radio group, tabs) may need arrow keys;
- **completed** — with the shortest key replay that gets there;
- **focus-lost** — a warning when focus falls back to `<body>` after the page changes;
- **inconclusive** (exit code 3) — the search hit a bound, a shadow-DOM or iframe boundary, or an ambiguous route, so
  TabQuest refuses to call it either way.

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
the pull request when the journey traps or blocks, uploading the trace and the generated Playwright test. It was built
from a Kiro spec and dogfooded on our own fixtures (`docs/ACTION.md`).

## How we built it

A pnpm monorepo in TypeScript, Node 22:

- `apps/fixtures` — three static Vite pages: the cursed checkout, the same page with `?fixed=1`, and a correctly built
  native `<dialog>` settings page. All three pass axe with zero serious or critical violations on load, which is the point.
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
reachability over edges of _all_ keys: a ring is a trap only when no tested key path reaches the goal or genuine
page-level focus (Tab leaving a control onto the page with no modal open). Merely changing focus is not an escape — an
Escape that only blurs to `<body>` while the dialog stays open, then Tabs straight back in, is still a trap. A modal ring
with an Escape or close control that really reaches the page is an `intentional-loop`. Truncation, and any route the
explorer could not test from every way it arrived, never produce a trap verdict: an incomplete graph is not evidence of
a prison, so those runs are reported as inconclusive.

Determinism was a design constraint, not an afterthought: the recorder stabilises with two `requestAnimationFrame` ticks
and never sleeps, every trace is schema-checked, and `tabquest replay --fail-on-diff` re-runs a trace and compares node
sets, edge sets, findings and step order, ignoring only timings. The hosted demo is a static site that replays traces
recorded by CI; we never fake exploration in the browser, because synthetic `KeyboardEvent`s do not move focus.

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

- The audit as measured on our own fixtures: the Cursed Checkout yields **exactly one trap** (container "Join the
  Coven"), reproduced by a two-key replay in about 20 seconds; the fixed page **completes with the keyboard alone** in
  seven keys in about a minute (56 s on a Mac, 60.7–61.7 s on the Linux CI runners) with an untruncated trace; Haunted Settings is an **intentional loop plus a
  completion**, never a trap.
- A classifier that distinguishes a keyboard trap from a correctly built modal, with property-based tests for the
  properties that distinguish them.
- Three themed fixtures that pass axe and still trap, block or complete a real journey.
- A trace format with a JSON schema, deterministic replay and diffing.
- Nonvisual parity: every visual state has a text equivalent, and our own UI passes axe with zero serious or critical
  violations in both themes — and it is built to be audited by TabQuest itself.
- A static demo that needs no backend, on free hosting, with no tracking.

## What we learned

Static accessibility tooling is necessary and insufficient. The failures that hurt most are behavioural and
state-dependent: a modal that traps, a button that is a `<div>`, a focus ring that loses focus to `<body>` when it
closes. None of those are markup shapes; all of them are reachable by pressing keys in a loop, which is exactly what a
bounded explorer does well.

We also learned to be suspicious of our own output. A tool that reports traps needs a definition sharp enough to be
falsifiable — "no edge leaves the component" was not, and produced a false positive on a correct dialog on the first
run.

## What's next

- Firefox and WebKit runs, since tab order and dialog focus differ at the edges.
- Exploring inside iframes and shadow DOM; today those runs are reported as inconclusive rather than guessed.
- Arrow-key widgets (radio groups, tabs, menus), which the five-key model cannot complete.
- Richer predicates (element visibility, ARIA state) so a task can express more than text and URL.
- Recording a "before/after" pair per fix and treating the red-to-green transition as the regression signal.

## Built with

TypeScript, Node 22, pnpm, Vite, React 19, SVG, Playwright, Vitest, fast-check, axe-core, GitHub Actions, GitHub Pages.

## How this was made (tooling, stated plainly)

A two-person team, each running several coding agents. Claude Code (Opus) orchestrated, integrated and reviewed; OpenCode
workers on DeepSeek V4.1 Flash implemented most of the code from written briefs. Codex acted as senior engineer and
independent reviewer: it designed the two-level explorer and the determinism and acceptance criteria, and wrote the
follow-up fixes; the explorer itself, the AT1–AT4 harness and the golden-trace pipeline were implemented by DeepSeek
workers (`hades-ds-explorer-at` for the G-20/G-23 work) against that design. The Kiro steering files and specs in
`.kiro/` were written by those agents in Kiro's formats, and the classifier core was implemented against those specs.
`docs/KIRO_LOG.md` is the canonical record of work done inside Kiro itself, and it lists only sessions that really
happened, with session ids and commits (51 rows, 54 Kiro-authored commits). They run from the `kiro-cli` + Playwright
MCP walk that got trapped in the shop (transcript and screenshot in `docs/kiro-evidence/`), through the backwards-wisp
feature built spec-first with ten property tests, the Kiro Power and its CI skill, the reusable GitHub Action, three
custom agents (`trap-hunter`, `provenance-auditor`, `a11y-reviewer`), five hooks including a provenance check on every
agent stop, a steering revision from real sessions, an independent property suite for the classifier, a 78-test web
hardening pass with mutation checks, and Windows fixes. One thing is still pending and is not claimed: the on-screen
red-to-green replay of the bugfix spec (issue #99). We would rather say that than claim credit Kiro has not earned.
Commits carry a `Built-With:` trailer naming the tool that wrote them, and `scripts/check-provenance.mjs` checks every
Kiro claim against them.
