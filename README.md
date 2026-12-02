> **Agents and new contributors: read [`AGENTS.md`](AGENTS.md) first, then [`GOAL.md`](GOAL.md).**

# TabQuest

**TabQuest turns keyboard-only navigation into a visible haunted maze and finds exactly where a real task gets stuck.**

A Kiroween 2026 entry (Devpost, **Costume Contest**).

axe checks markup, not journeys. No axe rule reliably detects a keyboard trap, and telling a genuine trap from an intentional modal loop needs behavioural judgement — so a checkout can pass axe with zero violations while a keyboard user cannot close the promo modal and cannot buy anything. TabQuest drives a real browser with nothing but **Tab, Shift+Tab, Enter, Space and Escape**, records every focus position, builds a graph of where each key sends you, and shows the exact step where the journey dies.

> **Bounded keyboard audit — not a WCAG certification.**

**Live demo:** <https://haadesx.github.io/Kiroween26/> — static site, no backend, no tracking.
Fixtures: [/fixtures/cursed-checkout/](https://haadesx.github.io/Kiroween26/fixtures/cursed-checkout/),
[/fixtures/cursed-checkout/?fixed=1](https://haadesx.github.io/Kiroween26/fixtures/cursed-checkout/?fixed=1),
[/fixtures/haunted-settings/](https://haadesx.github.io/Kiroween26/fixtures/haunted-settings/).

## For judges: 60-second tour

1. Open the live URL. The banner states the scope: a bounded keyboard audit, not a WCAG certification.
2. Pick **Cursed Checkout** in the task picker, then press **Summon** (or Space).
3. The will-o'-wisp walks the rooms with the recorded keystrokes. One room turns blood-red — *no keyboard exit* — and the trace list says which press did it: *Escape → focus stays on "Email" textbox in dialog "Join the Coven"*.
4. Switch to **Haunted Settings**. Once its trace is published, the same apparatus draws a purple warded circle instead of a red room: a focus loop with a working Escape is an `intentional-loop`, never a trap. Until then the panel says "Not recorded yet" — see the note below.
5. Press **Try it yourself** to open the fixture in a new tab and walk into the trap with your own keyboard. axe still passes it.
6. Press **Export test** to download the `@playwright/test` file generated for this trace.
7. Everything above works with the keyboard alone, has a text equivalent, and announces its changes in a live region.

The same walkthrough sits inside the app behind a "For judges: 60-second tour" disclosure, so the page guides itself.

The page also hosts **Possess the wisp**: a live, same-origin copy of the Cursed Checkout inside the page, with your own
keyboard trail beside it — "your path, not an audit". It is the one place where you can be trapped on purpose; press
**Escape twice** to leave, and the second press is handled by the demo rather than by the shop.

The hosted page replays traces recorded by real Playwright runs (see *Honest limits*); live exploration of an arbitrary URL is the local CLI. Until CI has published a task's trace, that task says "Not recorded yet", and Cursed Checkout falls back to the hand-written sample in `traces/sample/`, which the UI labels as demo data.

## Local quickstart

Node 22+ and pnpm 10 (`corepack enable` if you do not have pnpm).

```sh
pnpm install
pnpm exec playwright install chromium         # the explorer and the e2e suites drive a real browser
pnpm build
pnpm --filter @tabquest/fixtures preview      # http://localhost:4173 in another terminal

# Explore the haunted checkout and write a trace (exit code 1 = trap found, which is the point)
pnpm tabquest explore tasks/cursed-checkout.task.json --base http://localhost:4173/ --out traces/cursed.json

# The same task on the fixed page: keyboard-only completion, exit code 0
pnpm tabquest explore tasks/cursed-checkout-fixed.task.json --base http://localhost:4173/ --out traces/fixed.json

# Turn a trace's findings into a @playwright/test regression file
pnpm tabquest codegen traces/cursed.json --out tests/generated
pnpm exec playwright test tests/generated          # red: the trap test asserts "Escape must leave the dialog"
# Point the same spec at the fixed page instead of regenerating it:
TABQUEST_TASK_URL='http://localhost:4173/cursed-checkout/?fixed=1' \
  pnpm exec playwright test tests/generated
```

Exit codes: `0` no trap/blocked findings · `1` trap or blocked findings · `2` usage error or crash.
`pnpm tabquest --help` lists the commands (`explore`, `replay`, `codegen`); `tabquest replay <trace|dir> --fail-on-diff`
re-runs each trace's task and compares node sets, edge sets, findings and step order, ignoring only timings.

Full gate: `pnpm verify` (build, typecheck, lint, unit tests, contract + `.kiro` + schema checks, and the Playwright
suites).

## How it works

```mermaid
graph LR
  F["Fixtures<br/>apps/fixtures<br/>(themed shops)"] -->|"real keystrokes:<br/>Tab Shift+Tab Enter Space Escape"| R["Recorder<br/>packages/explorer/src/recorder"]
  R --> E["Explorer<br/>two-level bounded walk<br/>packages/explorer"]
  E --> C["Core<br/>SCC + classify + predicates<br/>packages/core"]
  C --> T["Trace JSON<br/>tabquest.trace/v1"]
  T --> W["Web UI<br/>maze + nonvisual trace<br/>apps/web"]
  T --> G["Codegen<br/>tabquest codegen"]
  G --> P["Deterministic Playwright test"]
```

1. **Record.** A real browser is driven with real key presses (no synthetic `KeyboardEvent`s — they do not move focus).
   After each press the recorder snapshots `document.activeElement`: a stable selector, role and accessible name, the
   enclosing open dialog, the geometry, and whether a visible focus indicator is painted.
2. **Explore.** A *macro state* is the DOM signature (URL, open dialogs, expanded widgets, the focusable ring). The
   explorer walks the Tab ring of each macro state, then, for each ring position × {Enter, Space, Escape}, opens a fresh
   context, replays the shortest prefix deterministically, presses one key and records the resulting macro state. It is
   bounded: 40 macro states, an 80-position ring, depth 25, 90 s per task.
3. **Classify.** Tarjan SCCs over Tab/Shift+Tab edges give the rings; exits are judged with edges of *all* keys. A ring
   is a `trap` only when it is not the page's top-level ring, no qualifying exit leaves it (Escape, or Enter/Space on a
   button or link), no path from it reaches the top-level ring or the goal, and the trace was not truncated. A loop whose
   nodes share a dialog and that Escape leaves is an `intentional-loop` — never a trap. `blocked` means the goal is
   unreachable and the graph is complete; `completed` carries the shortest key replay; `focus-lost` flags focus falling
   back to `<body>` after a state change. A truncated trace never yields a trap verdict.
4. **Show and export.** The web UI draws the graph as rooms and corridors and renders the same information as an ordered
   trace list with a live region. `tabquest codegen` writes a `@playwright/test` file for the supported cases: a test
   that a dialog trap must be leaveable with Escape (and, when the trace found one, via a focusable close control), and
   a goal test when the trace recorded a completed path. The trace itself keeps every finding.

## The three fixtures

| Fixture | URL | Static scan | Journey |
|---|---|---|---|
| Potions & Peril — Cursed Checkout | `/cursed-checkout/` | axe: 0 violations | trap: "Join the Coven" cannot be left by keyboard |
| Potions & Peril — fixed | `/cursed-checkout/?fixed=1` | axe: 0 violations | completes keyboard-only → "Order placed" |
| Hollow Hunters Supply — Haunted Settings | `/haunted-settings/` | axe: 0 violations | `intentional-loop`: Escape closes and restores focus |

All three are themed shops styled with system fonts and CSS-drawn ornaments only — no images, icon fonts or web fonts.
The cursed cart also carries one real checkbox, "Gift-wrap in cobwebs", with **no visible focus indicator**
(`outline: none` on `:focus` and `:focus-visible`): the one thing a recorder sees and axe never does.

## How Kiro was used

TabQuest was built for Kiroween, and the repository carries the Kiro artefacts at the root:

- [`.kiro/steering/`](.kiro/steering) — five steering files (`product`, `tech`, `structure`, `a11y-ui`,
  `explorer-determinism`) in Kiro's native format.
- [`.kiro/specs/`](.kiro/specs) — three requirements-first specs with EARS acceptance criteria and correctness
  properties: [`focus-graph-core`](.kiro/specs/focus-graph-core), [`keyboard-explorer`](.kiro/specs/keyboard-explorer),
  [`haunted-ui`](.kiro/specs/haunted-ui).
- [`.kiro/settings/mcp.json`](.kiro/settings/mcp.json) — the Playwright MCP server configuration for Kiro sessions.

**Provenance, stated plainly.** The specs and steering files were written by our AI agent team *in Kiro's formats*,
against them the graph/classifier core is implemented in `packages/core/src/**`, and every commit says which tool
actually wrote it (`Built-With:` trailer). [`docs/KIRO_LOG.md`](docs/KIRO_LOG.md) is the canonical record of actions
performed inside Kiro itself, and it only lists sessions that really happened. So far that is one: a `kiro-cli` +
Playwright MCP session that walked the deployed Cursed Checkout, got trapped in "Join the Coven", and left its
transcript and screenshot in [`docs/kiro-evidence/`](docs/kiro-evidence). We would rather say that than imply work Kiro
did not do.

## What we have verified

Against the three fixtures, driven by `tabquest explore` (wall-clock times vary by machine; AT1–AT4 evidence is tracked in
[#17](https://github.com/Haadesx/Kiroween26/issues/17)):

| Task | Result |
|---|---|
| Cursed Checkout | exit 1: **exactly one `trap`**, container `"Join the Coven"`, reproduced by a two-key replay (`Shift+Tab`, `Enter`) in **≈20 s**, not truncated — plus one `blocked` for the unreachable "Place order". |
| Cursed Checkout (`?fixed=1`) | exit 0: **`completed`** with a seven-key replay in **≈1 min** (56 s on the author's Mac, 60.7–61.7 s on the Linux CI runners), not truncated; the promo dialog is reported as an `intentional-loop`, never a trap. |
| Haunted Settings | exit 0: **`intentional-loop`** for the native dialog plus **`completed`** in two keys, ≈5 s. No traps. |

The exported test is red on the cursed page and green on the fixed one; the demonstration is in [#52](https://github.com/Haadesx/Kiroween26/pull/52). `pnpm verify` runs the unit suites, both Playwright suites and the contract/schema checks. `scripts/smoke-deployed.mjs`
checks the live site — app, all three fixtures, axe and the export download — and `.github/workflows/smoke.yml` runs it
whenever a Pages deploy finishes.

## Honest limits

- **Not a WCAG certification.** A bounded, keyboard-only, behavioural audit of one task. It says nothing about screen
  readers, zoom, contrast ratios (use axe for that — it is what our fixtures pass while failing the journey) or
  non-keyboard assistive technology.
- **Chromium only.** Real keystrokes through Playwright's Chromium; Firefox and WebKit behave differently at the edges
  (for example where focus goes when Tab leaves a modal dialog).
- **Bounded.** 40 macro states / 80 ring positions / depth 25 / 90 s. When a bound is hit the trace is marked
  `truncated` and no trap verdict is emitted from it.
- **One task at a time.** You state a completion predicate (visible text, URL, or a focused control); TabQuest checks
  that one journey, not "accessibility".
- **No iframes, no arbitrary-URL scanning from the hosted site.** Live exploration is the local CLI; the hosted demo
  replays traces recorded by CI.
- **The hosted demo is exactly as fresh as the last CI recording.** Tasks without a recorded trace say "Not recorded
  yet" rather than showing a fabricated map, and the sample trace that ships in `traces/sample/` is hand-written demo
  data, labelled as such in the UI.
- **The export is the generated spec, not a live generator in the browser.** The in-page "Export test" button downloads
  the spec that `tabquest codegen` produced at build time for the bundled trace; to generate one from a fresh run, use
  the CLI.

## Tooling disclosure

A two-person team, each running several coding agents. Claude Code (Opus) acted as orchestrator, architect, integrator
and final reviewer. OpenCode workers on DeepSeek V4.1 Flash implemented most of the code from written briefs. Codex
acted as senior engineer and independent reviewer: it designed the two-level explorer and the determinism and
acceptance criteria, and wrote the follow-up fixes. The explorer, the AT1–AT4 harness and the golden-trace CI were
implemented by DeepSeek workers (`hades-ds-explorer-at` for the G-20/G-23 work) against that design. Every pull request into `dev` is meant to pass its review, but Codex was offline for part of the build
window, so pull requests #38–#47 were merged under the documented exception in `GOAL.md` — ds-review PASS plus a green
integrated `verify:p1`, labelled `codex-review-pending`, with Codex reviewing them after merge and its findings becoming
fix items. The Kiro steering files and specs were authored by those agents in Kiro's own formats, as disclosed above.
Coordination happened entirely through the repository: `GOAL.md` for the plan and claims, one issue per work item, pull
requests with review comments, and commit trailers naming the tool that wrote each change. Nothing in this repository is
copied from another project.

## Progress

| Phase | Status |
|---|---|
| P0 Bootstrap | ✅ done |
| P1 Foundations (fixtures, recorder, UI shell, Kiro specs, core) | ✅ done |
| P2 Engine (explorer, CLI/codegen, maze, golden traces) | in progress |
| P3 Haunt + Harden (costume pass, dogfood, Kiro bugfix) | in progress |
| P4 Submission (docs, video, Devpost) | in progress |

## Licence

MIT — see [LICENSE](LICENSE).
