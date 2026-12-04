# TabQuest

![Animated screen recording of TabQuest replaying its Cursed Checkout trace on a lamp-lit paper case file: a glowing wisp walks from Checkout into the "Join the Coven" popup while a red string traces its path, and the popup's room is marked "NO KEYBOARD EXIT". Then Show fix loads the fixed trace, and the wisp walks out through the shipping form to the order confirmation page.](docs/media/tabquest-hero.gif)

**Find where keyboard users get lost — before they do.**

TabQuest turns keyboard-only navigation into a visible haunted maze and finds the exact step where a real task
gets stuck.

A Kiroween 2026 entry (Devpost, **Costume Contest**). **Demo video (2:59):** <https://youtu.be/VR6XbkFziDk>

> **Bounded keyboard audit — not a WCAG certification.**

**Live demo:** <https://haadesx.github.io/Kiroween26/>. Static site, no backend, no tracking.
Fixtures: [/fixtures/cursed-checkout/](https://haadesx.github.io/Kiroween26/fixtures/cursed-checkout/),
[/fixtures/cursed-checkout/?fixed=1](https://haadesx.github.io/Kiroween26/fixtures/cursed-checkout/?fixed=1),
[/fixtures/haunted-settings/](https://haadesx.github.io/Kiroween26/fixtures/haunted-settings/).

## Use it in your CI

The repository root is also a composite GitHub Action: it explores your own task files against a preview URL with
real keystrokes and fails the job on a trap or a blocked task. Inputs and the full guide are in
[`docs/ACTION.md`](docs/ACTION.md).

```yaml
- uses: Haadesx/Kiroween26@<ref>
  with:
    tasks: 'a11y/*.task.json'
    base-url: ${{ steps.deploy.outputs.url }}
    fail-on: 'trap,blocked'
    artifact-name: 'keyboard-audit'
```

## What it does

axe checks markup, not journeys. No axe rule reliably detects a keyboard trap, and telling a genuine trap from an
intentional modal loop needs behavioural judgement, so a checkout can pass axe with zero serious or critical violations
and still trap a keyboard user in a promo modal they cannot close.

TabQuest drives a real browser with nothing but **Tab, Shift+Tab, Enter, Space and Escape**, records every focus
position, builds a graph of where each key sends you, and shows the exact step where the journey dies.

## For judges: 60-second tour

1. Open the live URL. The banner states the scope: a bounded keyboard audit, not a WCAG certification.
2. **Cursed Checkout** is selected. Press **Summon** (or Space) and the will-o'-wisp walks the rooms with the
   recorded keystrokes; the trace list beside it advances one line per press.
3. The golden recording is five presses — `Shift+Tab`, `Enter`, `Tab`, `Tab`, `Escape`. The last one changes
   nothing: focus is still on the **Email** textbox inside **Join the Coven**. That room is drawn blood-red with a
   carved "No keyboard exit" sigil, and the findings panel explains why the ring cannot be left.
4. Press **Show fix**. The same task, re-recorded after the fix, completes in **seven keys**; the maze marks the
   goal node and the findings panel reports `completed`.
5. Switch to **Haunted Settings**. The same apparatus draws a purple warded ring instead of a red room: a focus
   loop that Escape leaves is an `intentional-loop`, never a trap.
6. Press **Try it yourself** to open the fixture and walk into the trap with your own keyboard; **Possess the
   wisp** further down the page does the same inside the page, with your own path beside it. Press **Escape
   twice** to leave; the shop swallows the first press.
7. Press **Export test** to download the `@playwright/test` regression test generated for the bundled trace. It
   asserts the desired behaviour, so it fails on the cursed page and passes on the fixed one.

Everything above works with the keyboard alone, has a text equivalent, and announces its changes in a live
region. The same walkthrough sits inside the app behind the **For judges: 60-second tour** disclosure.

## Golden traces

The hosted demo replays traces recorded by real Playwright in CI, not hand-written data:

- [`.github/workflows/golden.yml`](.github/workflows/golden.yml) records all three tasks against the fixtures on
  every push to `dev` and commits the result to [`traces/golden/`](traces/golden).
- The app bundles those files, so no task says "Not recorded yet"; under the maze it prints where the recording
  came from, in the form `Recorded <date> by real Playwright in CI (<browser>); <N> key presses mapped.` Every value
  comes from the trace: `<N>` is `stats.presses`, every press the explorer made, not the five in the demo replay.
- [`.github/workflows/smoke.yml`](.github/workflows/smoke.yml) runs `scripts/smoke-deployed.mjs` against the live
  site after a deploy: app, all three fixtures, axe and the export download.

Live exploration of an arbitrary URL is the local CLI. The hosted site is static by design (AT7).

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

Exit codes: `0` no trap/blocked findings · `1` trap or blocked findings · `2` usage error or crash ·
`3` truncated without a verdict (an incomplete run is reported as INCONCLUSIVE, never as clean).
`pnpm tabquest --help` lists the commands (`explore`, `replay`, `codegen`); `tabquest replay <trace|dir>
--fail-on-diff` re-runs each trace's task and compares node IDs, keyed edges, findings and indexed steps, ignoring
timings and other volatile data such as press counts. Plain `replay` also exits 1 when the fresh run has a trap, which a golden trace of Cursed Checkout always does;
`--diff-only` exits on drift alone (`1` a trace differs, `3` identical but truncated, `0` identical) even when the fresh run has a trap (a changed finding still counts as a difference).

Full gate: `pnpm verify` (build, typecheck, lint, unit tests, contract + `.kiro` + schema checks, and the Playwright
suites).

## Architecture

TabQuest has two halves that record and show: they meet at the trace JSON files, and at build time the web
app also uses the explorer's test generator for Export test.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/architecture/tabquest-architecture-dark.svg">
  <img alt="TabQuest system architecture. A task file goes to the @tabquest/cli, which runs @tabquest/explorer; the explorer presses real keys in Playwright Chromium against the fixtures app, asks @tabquest/core to build the focus graph and classify it, and writes trace JSON. The React web app bundles those traces (plus the real-world before/after traces) at build time, the deploy workflow publishes it to GitHub Pages, and visitors open it over HTTPS. The golden-traces workflow, the GitHub Action and a Kiro hook each run the CLI." src="docs/architecture/tabquest-architecture-light.svg">
</picture>

How to read it:

- **Recording.** A task file goes to the `@tabquest/cli`, which runs `@tabquest/explorer`. The explorer presses
  real keys in Playwright Chromium against the fixtures app, and the explorer writes a trace JSON file.
  `@tabquest/core` is pure logic with no I/O: it turns the recorded focus states into a graph and finds the traps.
- **Showing.** The web app bundles the trace files at build time, so the live site has no server.
- **What runs the CLI.** Several things do: the golden-traces workflow on every push to `dev`, which records the
  golden traces and commits them to [`traces/golden/`](traces/golden); the dogfood workflow, which audits this
  repo's own web UI through `scripts/dogfood.mjs` on every push to `dev`; the GitHub Action, in other
  repositories and, through the action-dogfood workflow, in this one; and a Kiro hook that replays the golden
  traces when a fixture file is saved. Real-world cases are recorded on a local machine with the same CLI, not
  in CI.

The diagram below follows one trace through the engine, the web UI and codegen.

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

1. **Record.** A real browser is driven with real key presses (no synthetic `KeyboardEvent`s: they do not move
   focus). After each press the recorder snapshots `document.activeElement`: a stable selector, role and
   accessible name, the enclosing open dialog, the geometry, and whether a visible focus indicator is painted.
2. **Explore.** A _macro state_ is the DOM signature (URL, open dialogs, expanded widgets, the focusable ring).
   The explorer walks the Tab ring of each macro state, then, for each ring position × {Enter, Space, Escape},
   opens a fresh context, replays the shortest prefix deterministically, presses one key and records the
   resulting macro state. It is bounded: 40 macro states, an 80-position ring, depth 25, 90 s per task.
3. **Classify.** Tarjan SCCs over Tab/Shift+Tab edges give the rings; escape is judged by reachability over edges
   of _all_ keys. The page itself is evidenced by an observed Tab or Shift+Tab from a control outside any modal onto
   `<body>`, and an untruncated ring is a `trap` only when no tested key path reaches that page-level boundary or the
   goal. Merely leaving the dialog is not enough: an Escape that only blurs to `<body>` while the dialog stays open,
   then Tabs straight back in, is still a trap. A named modal loop with a qualifying exit (Escape, or Enter/Space on a
   button or link) that reaches the boundary or the goal without re-entering the ring is an `intentional-loop`, never
   a trap. A truncated run is never a trap, and when a would-be trap reaches the same `<body>` position through
   several Enter, Space or Escape arrivals and an allowed Tab direction was left untested after one of them, the run
   is reported as inconclusive rather than a trap (the rule is the #108 Decision in
   [`GOAL.md`](GOAL.md)). `blocked` means the goal is unreachable and the graph is complete; `completed` carries the
   shortest key replay; `focus-lost` flags focus falling back to `<body>` after a state change.
4. **Show and export.** The web UI draws the graph as rooms and corridors (macros that share a URL and dialog
   become one room with variant rings) and renders the same information as an ordered trace list with a live
   region. `tabquest codegen` writes a `@playwright/test` file for the supported cases; the web app bundles the
   generated specs and downloads them from the **Export test** button.

## The three fixtures

| Fixture                                  | URL                         | Static scan             | Journey (golden recording)                                                                                                                           |
| ---------------------------------------- | --------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Potions & Peril — Cursed Checkout        | `/cursed-checkout/`         | axe: 0 serious/critical | `trap` in "Join the Coven" — witnessed by a **2-key** replay (`Shift+Tab`, `Enter`); the bundled demo plays 5 — plus one `blocked` for "Place order" |
| Potions & Peril — fixed                  | `/cursed-checkout/?fixed=1` | axe: 0 serious/critical | `completed` in 7 keys; the promo dialog is an `intentional-loop`                                                                                     |
| Hollow Hunters Supply — Haunted Settings | `/haunted-settings/`        | axe: 0 serious/critical | `intentional-loop` for the native dialog, `completed` in 2 keys                                                                                      |

All three are themed shops styled with system fonts and CSS-drawn ornaments only: no images, icon fonts or web
fonts. The cursed cart also carries one real checkbox, "Gift-wrap in cobwebs", with **no visible focus indicator**
(`outline: none` on `:focus` and `:focus-visible`): the one thing a recorder sees and axe never does. The maze
draws such nodes as dashed "ghost" tiles whose title says _no visible focus indicator_.

## What we have verified

| Check                               | Evidence                                                                                                                                                                                              |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cursed Checkout is trapped          | golden trace `traces/golden/cursed-checkout.trace.json`: one `trap` (container "Join the Coven"), one `blocked`, not truncated                                                                 |
| The fixed page completes            | golden trace `cursed-checkout-fixed.trace.json`: `completed` in 7 keys, not truncated                                                                                                          |
| A correct dialog is not a trap      | golden trace `haunted-settings.trace.json`: `intentional-loop` + `completed` in 2 keys, not truncated                                                                                                          |
| The exported test is red then green | `tabquest codegen` spec fails on the cursed page and passes against `?fixed=1` (see [PR #52](https://github.com/Haadesx/Kiroween26/pull/52))                                                          |
| Web accessibility checks            | the web e2e suite (keyboard, focus visibility, axe in both themes, reduced motion) runs in CI on every PR                                                                                             |
| The deployed site works             | `scripts/smoke-deployed.mjs` in [`.github/workflows/smoke.yml`](.github/workflows/smoke.yml)                                                                                                          |
| TabQuest audits its own UI          | [`dogfood.yml`](.github/workflows/dogfood.yml) run [46870071882](https://github.com/Haadesx/Kiroween26/actions/runs/46870071882): one `completed` in 5 presses, 8 macro states, ≈159 s, not truncated |

TabQuest dogfoods its own UI with the real explorer (G-31) on every push to `dev`. The full graph of the UI
takes about 120 s locally and about 160 s on a GitHub runner, so the task budget is 300 s ([#97](https://github.com/Haadesx/Kiroween26/pull/97));
the earlier 180 s budget truncated on the runner ([#96](https://github.com/Haadesx/Kiroween26/issues/96)).

## Verification and provenance

- [`docs/PROVENANCE.md`](docs/PROVENANCE.md): what the `Goal:` / `Agent:` / `Built-With:` commit trailers mean and
  how the checks keep them honest.
- [`docs/VERIFY_REPORT.md`](docs/VERIFY_REPORT.md): the consolidated end-to-end verification report: a fresh clone
  of `dev` and AT1–AT9 PASS against the deployed site, with the commands and their output.
- [`docs/KIRO_LOG.md`](docs/KIRO_LOG.md): the canonical record of actions actually performed inside Kiro.

## How Kiro was used

Kiro did real work here, not decoration. Both teammates ran it: the teammate on his machine, and Hades in Kiro CLI
3.8.1. [`docs/KIRO_LOG.md`](docs/KIRO_LOG.md) records Kiro's work with the commit each session
produced and a session id wherever one was captured, and [`docs/KIRO_WRITEUP.md`](docs/KIRO_WRITEUP.md) is the full
account. Some early examples, then the later work:

- **Trap walk (G-14, `590ed99`, PR #69).** `kiro-cli` 3.8.1 drove the Playwright MCP through the deployed Cursed
  Checkout with the keyboard and got stuck in "Join the Coven". Transcript and screenshot:
  [`docs/kiro-evidence/`](docs/kiro-evidence).
- **Backwards wisp (G-38, PR #75, merge `9734506`).** Spec authored in Kiro spec mode (`sess_1ba19cf4`, `35eaa1a`),
  revised after review (`sess_45a99e6b`), then tasks 1–8 executed with eight fast-check properties
  (`sess_a5481bbb`, `3c2f5e8`), two review fixes (`sess_9303dd11` `ec57033`, `sess_b1afc48e` `f43894a`) and the
  golden-trace e2e follow-up (`sess_e95f2d67`, `71a00c9`).
- **Reusable GitHub Action (G-48, PR #95, merge `1320a75`).** Spec plus tasks (`sess_7a8e786e`, `d3fcc4e`), a fix
  from the first real runner (`sess_bbfe3fb1`, `80a3755`), review fixes (`sess_708e27ed`, `0e4e8a9`).
- **Kiro Power (G-47, PR #84, merge `0cf8291`).** Built in `kiro-cli` (`sess_caae99e7`, `daa19f2`), installed and
  activated on a keyboard-trap question ([`docs/kiro-evidence/g47-power-activation.md`](docs/kiro-evidence/g47-power-activation.md)),
  skill corrected against the real source after review (`sess_e217d11f`, `dc9172f`).
- **Trap-hunter run (G-39, PR #91).** The custom `trap-hunter` agent walked Haunted Settings through the Playwright
  MCP (`sess_31aeabf6`, `01b9621`) and matched `tabquest explore` on the same page.
- **Windows hook fix (G-39, PR #90).** Kiro rewrote the four hook matchers separator-agnostically and extended
  `scripts/check-hooks.mjs` with POSIX and Windows path checks (`sess_2936a173`, `f48a941`).
- **Hook red → green, recorded (G-32/G-39, PR #163).** An early real replay showed the fixture hook could never
  pass, so Kiro added `replay --diff-only` spec-first (`125b5f1`). Then, in Kiro CLI with the `trap-fix-runner` agent,
  the bugfix spec ran red to green on each save: exit 0, exit 1 (`DIFFERENT`) with the Escape route removed, exit 0
  after Kiro wrote it back from the spec (`ce05cc0`). Hook log and terminal recording:
  [`docs/kiro-evidence/g32-hook-red-green.md`](docs/kiro-evidence/g32-hook-red-green.md).
- **Kiro reviewed our redesign (G-54, PR #160).** The `a11y-reviewer` agent reviewed the paper restyle (#153); Kiro
  restored the two non-colour cues it had dropped (the current-step ink bar and the finding-kind glyphs) and replaced
  two hard-coded colours with theme tokens.
- **Day-two hardening.** Kiro sessions added the core unit gaps and a recorded mutant review (#155, #168),
  scroll-invariant focus rects (#152), line-ending and encoding guards (#151, #141) and portable scripts (#159); #157
  tests the tooling disclosures and steering against the shipped classifier, and #164 tests the README and DEVPOST
  claims against the golden traces.
- **Kiro Crew.** The companion app [TabQuest Patrol](https://github.com/MuditxGarg/tabquest-patrol) ran a manual audit
  of the deployed Cursed Checkout inside Kiro Crew
  ([screenshot](docs/kiro-evidence/g55-crew-patrol-log.jpg)).

**Who wrote the files in Kiro's formats.** Not all of them were Kiro's. The original steering files, the three early
specs (`focus-graph-core`, `keyboard-explorer`, `haunted-ui`), the bugfix spec, the four hooks and the `trap-hunter`
agent were written by `hades-ds-kiro-specs` and `hades-ds-kiro-extras` (`Built-With: deepseek`, PRs
[#44](https://github.com/Haadesx/Kiroween26/pull/44) and [#63](https://github.com/Haadesx/Kiroween26/pull/63)) against
the Kiro v1 reference; the graph/classifier core in `packages/core/src/**` was implemented by DeepSeek workers against
`focus-graph-core`, and the `?fixed=1` fixture behind the bugfix spec by a DeepSeek worker too. The later artefacts
(`backwards-wisp`, `github-action`, the Power manifest and the hook-matcher rewrite) were produced in Kiro sessions, and
their commits say `kiro-spec`, `kiro-pbt`, `kiro-cli` or `kiro-hook`. Session ids are given where they were captured;
some rows have none. Commits carry a `Built-With:` trailer naming the tool that ran, and `scripts/check-provenance.mjs`
lists older commits whose trailers git cannot parse as warnings rather than hiding them;
[`docs/KIRO_LOG.md`](docs/KIRO_LOG.md) is the canonical record of what happened inside Kiro.

**Artefacts:** steering in [`.kiro/steering/`](.kiro/steering); requirements-first specs in
[`.kiro/specs/`](.kiro/specs), including [`backwards-wisp`](.kiro/specs/backwards-wisp),
[`cursed-checkout-trap-fix`](.kiro/specs/cursed-checkout-trap-fix) and [`github-action`](.kiro/specs/github-action);
seven hooks across six files in [`.kiro/hooks/`](.kiro/hooks), including a Stop hook for provenance; four custom
agents in [`.kiro/agents/`](.kiro/agents) (`trap-hunter`, `provenance-auditor`, `a11y-reviewer`, `trap-fix-runner`);
[`.kiro/settings/mcp.json`](.kiro/settings/mcp.json); and the Power in
[`powers/tabquest-keyboard-audit/`](powers/tabquest-keyboard-audit). The narrated demo video is separate from the
terminal recording above.

## Honest limits

- **Not a WCAG certification.** A bounded, keyboard-only, behavioural audit of one task. It says nothing about
  screen readers, zoom, contrast ratios (use axe for that; it is what our fixtures pass while failing the
  journey) or non-keyboard assistive technology.
- **Chromium only.** Real keystrokes through Playwright's Chromium; Firefox and WebKit behave differently at the
  edges (for example where focus goes when Tab leaves a modal dialog).
- **Bounded.** 40 macro states / 80 ring positions / depth 25 / 90 s. When a bound is hit the trace is marked
  `truncated` and no trap verdict is emitted from it.
- **One task at a time.** You state a completion predicate (visible text, URL, or a focused control); TabQuest
  checks that one journey, not "accessibility".
- **No shadow DOM or iframe interiors.** The recorder reads `document.activeElement` on the top-level document, so
  focus inside a shadow root collapses to its host and two positions inside the same iframe are indistinguishable. A
  trap whose every node is an iframe is suppressed rather than reported (`packages/explorer/src/explore.ts`), so a page
  that hides its journey in one is under-reported, not proven clean.
- **No arrow-key widgets.** A journey that needs arrows (radio groups, tabs, menus) cannot be completed with
  Tab/Shift+Tab/Enter/Space/Escape, so it is reported as `blocked`, which is honest but not the same as a real trap.
- **Focus moved on a timer can be missed.** The recorder settles after the page's own paint, so focus that jumps on a
  later `setTimeout`/animation is not attributed to the key that triggered it.
- **Hidden JavaScript state can change a route.** Two visits with the same observed focus and page state can respond
  differently to the next key when the application keeps additional state outside the recorded DOM.
- **No arbitrary-URL scanning from the hosted site.** Live exploration is the local CLI; the hosted demo replays
  traces recorded by CI.
- **The export is the generated spec, not a live generator in the browser.** The button downloads the spec that
  `tabquest codegen` produced at build time for the bundled trace; to generate one from a fresh run, use the CLI.

## Tooling disclosure

A two-person team, each running several coding agents.

- **Claude Code (Opus)** acted as orchestrator, architect, integrator and final reviewer.
- **OpenCode workers on DeepSeek V4.1 Flash** implemented most of the code from written briefs, including the core,
  the CLI, the web shell and the maze.
- **Codex** acted as senior engineer and independent reviewer: it designed the two-level explorer and the
  determinism and acceptance criteria, wrote follow-up fixes, and reviews every pull request before it merges.
- **Kiro** (run by both teammates) did the logged work in "How Kiro was used" above. The earliest `.kiro/` files were
  written by DeepSeek workers in Kiro's formats; Kiro made the later specs, agents and fixes, and `docs/KIRO_LOG.md`
  lists only what Kiro itself did.

Every pull request into `dev` is meant to pass that review; Codex was offline for part of the build window, so PRs
#38–#47 were merged under the documented exception in [`GOAL.md`](GOAL.md): ds-review PASS plus a green integrated
`verify:p1`, labelled `codex-review-pending`, with Codex reviewing them after merge and its findings becoming fix
items. Coordination happened entirely through the repository: `GOAL.md` for the plan and claims, one issue per work
item, pull requests with review comments, and commit trailers naming the tool that wrote each change. Nothing here
is copied from another project.

## Progress

| Phase                                                           | Status                                                                                                                     |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| P0 Bootstrap                                                    | ✅ done                                                                                                                    |
| P1 Foundations (fixtures, recorder, UI shell, Kiro specs, core) | ✅ done                                                                                                                    |
| P2 Engine (explorer, CLI/codegen, maze, golden traces)          | ✅ done                                                                                                                    |
| P3 Haunt + Harden (costume pass, dogfood, Kiro bugfix)          | ✅ done — Kiro hook red→green recorded (#163)                                                                               |
| P4 Submission (docs, video, Devpost)                            | docs done; video on YouTube; blog post and Devpost submit are human steps                                                  |

## Licence

MIT, see [LICENSE](LICENSE).

> **Agents and new contributors: read [`AGENTS.md`](AGENTS.md) first, then [`GOAL.md`](GOAL.md).**
