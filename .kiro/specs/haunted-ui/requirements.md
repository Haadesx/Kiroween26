# Requirements Document

## Introduction

`apps/web` is the demo a judge sees: a two-pane haunted maze and its text equivalent, driven by a
`Trace` recorded by real Playwright in CI. It is also the proof of the product's third guardrail:
TabQuest's own interface must pass TabQuest's own audit. The app is static. It loads bundled traces,
replays them, and never explores a page itself. The one live element, "Possess the wisp", only
listens to the visitor's own keystrokes inside a same-origin copy of a fixture (Requirement 15).

This spec covers `apps/web/src/{app,trace,controls,maze,possess,theme}`, `apps/web/tests/**` and
`apps/web/scripts/**`. Each requirement ends with an "Implemented in" and a "Covered by" line naming
repository paths; "Covered by: none" means no automated test asserts it today (see the open
questions in `design.md`). Requirements 1 to 11 keep the numbers of the original spec; Requirements
12 to 19 record shipped behaviour the original spec did not have. Detection of backwards focus jumps
is specified in `.kiro/specs/backwards-wisp/`; this spec only states how the web app surfaces it.

## Glossary

- **Web_App**: the single static React 19 page built from `apps/web`.
- **Trace**: the recorded run defined in `packages/core/src/types.ts` (frozen); the Web_App's only input.
- **room**: one open-dialog-and-URL group of macro states drawn as a haunted chamber. Macros that
  share a URL and the same open dialogs are one room.
- **variant**: one macro's Tab ring drawn as a sub-corridor inside its room.
- **corridor**: a variant's Tab ring, drawn as a row of tiles joined by a path.
- **tile**: one recorded focus position (`NodeId`) drawn inside a corridor.
- **wisp**: the marker standing on the tile that holds focus at the cursor.
- **ghost**: a tile, trace step or summary entry for a control that received focus with no visible
  focus indicator (`FocusSnapshot.visibleFocus === false`, body excluded).
- **cursor**: the 1-based index into `trace.steps` currently on screen. Maze `step` 0 means "before
  the first press" and puts the wisp on the start node.
- **Step_List**: the ordered list `#trace-list`, the full text equivalent of the maze.
- **Live_Region**: the single polite `role="status"` element `[data-testid="live-region"]`.
- **Findings_Panel**: the `Findings` section listing each `Finding` of the Trace.
- **Judges_Tour**: the "For judges: 60-second tour" `<details>` disclosure.
- **Judge_Headline**: the one-line verdict strip `[data-testid="judge-headline"]`.
- **Possess_Panel**: the "Possess the wisp" section that embeds a fixture in an iframe.
- **Golden_Trace**: a trace under `traces/golden/` recorded by real Playwright in CI. A
  **Sample_Trace** under `traces/sample/` is hand-written.
- **Qualifying_Exit**: Escape, or Enter/Space on a button or link. A `trap` has no Qualifying_Exit
  (GOAL.md Decision 2026-12-02); the Web_App draws and words whatever the Trace's findings say and
  never re-classifies.

## Requirements

### Requirement 1: Information architecture

**User Story:** As a judge, I want one screen that tells me what this is, lets me pick a fixture and
shows the result, so that I understand the product in ten seconds.

#### Acceptance Criteria

1. WHEN the page loads, THE Web_App SHALL render an `<h1>` "TabQuest", the tagline "Find where
   keyboard users get lost — before they do", and the permanent banner "Bounded keyboard audit — not
   a WCAG certification" in the header.
2. WHEN the page loads, THE Web_App SHALL offer a task picker (`<select id="task-select">`) listing
   Cursed Checkout, Cursed Checkout (fixed) and Haunted Settings.
3. WHEN a task is picked, THE Web_App SHALL show the task title and blurb, a replay controls row, a
   two-pane area with the maze and the Step_List, the Findings_Panel, the Possess_Panel, the Export
   test section and the How it works section.
4. THE Web_App SHALL render footer links to the repository ("Source on GitHub"), the Kiro log
   (`docs/KIRO_LOG.md` on `main`) and the fixtures.
5. WHEN a trace is selected, THE Web_App SHALL render it without any network request beyond the
   static assets and bundled traces.
6. THE Web_App SHALL render a "Skip to main content" link as the first focusable element, targeting
   `<main id="main" tabIndex="-1">`.
7. WHEN the selected task has no bundled trace, THE Web_App SHALL show "Not recorded yet." in the
   trace pane, "No maze map yet for this task." in the maze pane, keep every replay control mounted
   but disabled, and render a button "Back to <task label>" that selects the first other task that
   has a trace.
8. WHEN "Back to <task label>" is activated, THE Web_App SHALL move focus to the task picker before
   the button unmounts, and announce "Showing <task label>." in the Live_Region.
9. WHEN a bundled trace is shown, THE Web_App SHALL render a provenance line stating the recording
   date and either "by real Playwright in CI (<browser>)" for a Golden_Trace or "from a hand-written
   sample, not yet a CI recording" for a Sample_Trace.
10. THE Web_App SHALL render the trace summary line "<n> steps · <n> focus positions · <n> findings"
    with every number taken from the Trace.

_Implemented in:_ `apps/web/src/app/App.tsx`, `apps/web/src/trace/provenance.ts`,
`apps/web/src/trace/loadTraces.ts`, `apps/web/index.html`.
_Covered by:_ `apps/web/src/app/App.test.tsx` (picker, no-recording state, "Back to Cursed Checkout"),
`apps/web/tests/task-picker.pw.ts`, `apps/web/tests/keyboard.pw.ts` (skip link, order),
`apps/web/tests/show-fix.pw.ts` (back control). Criteria 1.1 and 1.4 (banner text, footer links):
`apps/web/tests/judge-first-10s.pw.ts` checks footer link resolution; the banner text has no
dedicated assertion.

### Requirement 2: The haunted maze

**User Story:** As a viewer, I want the focus path drawn as a maze, so that a trap is visible before
it is read.

#### Acceptance Criteria

1. WHEN a trace is shown, THE Maze SHALL draw one room per URL-and-dialog group of macro states, one
   tile per recorded focus position in Tab-ring order, corridor paths joining consecutive tiles, and
   the wisp at the cursor's node.
2. WHEN a finding is present, THE Maze SHALL draw it in the agreed language: `trap` a blood-red room
   with a carved circle-slash sigil labelled "No keyboard exit"; `intentional-loop` a purple warded
   circle with an exit door labelled with the key the recorded edges prove leaves the loop (Esc,
   Enter, Space, or a count of exits); `blocked` a tombstone labelled "Goal unreachable" with the
   goal in the predicate's own words; `completed` a lantern-lit path to an exit door; `focus-lost` a
   fog patch labelled "Focus lost: no visible focus".
3. WHEN the maze is drawn, THE Maze SHALL give every room, tile, folded node, connector and finding
   marker a `<title>`, and the `<svg>` SHALL carry `role="img"`, `aria-labelledby="maze-title"` and
   `aria-describedby="trace-list"`, so the drawing always has a text twin.
4. WHEN a maze element represents a finding, THE Maze SHALL pair its colour with a distinct shape and
   a text label; colour SHALL NOT be the only signal.
5. WHEN the cursor moves, THE Maze SHALL move the wisp to the cursor's node and leave a faint trail
   of earlier presses plus a tail of the last three, without re-running the layout.
6. WHEN several identical findings fall in one room, THE Maze SHALL fold them into one marker
   carrying a count.
7. THE Maze SHALL derive the exit key named on a warded loop from the Trace's edges (Escape, or
   Enter/Space on a button or link) and SHALL NOT assume Escape.
8. WHEN a `blocked` finding and a `trap` finding both exist, THE Maze SHALL report the trap as
   "observed separately" in the blocked marker's title and SHALL NOT offer it as the cause.

_Implemented in:_ `apps/web/src/maze/Maze.tsx`, `apps/web/src/maze/layout.ts`,
`apps/web/src/maze/Maze.module.css`.
_Covered by:_ `apps/web/src/maze/Maze.test.tsx` (image role, titles on every tile/room/marker, text
beside every icon, wisp on start node and step 9, trail and tail),
`apps/web/src/maze/layout.test.ts` (rooms, tiles, markers, trail), `apps/web/tests/maze-legibility.pw.ts`.

### Requirement 3: The maze contract

**User Story:** As the UI shell owner, I want one narrow maze interface, so that the drawing can be
replaced without touching the page.

#### Acceptance Criteria

1. THE Maze SHALL accept exactly `{ trace, step, reducedMotion }`, where `step` is the 1-based cursor
   (0 allowed, meaning before the first press) and `reducedMotion` is a boolean.
2. THE Web_App SHALL render the maze only through the `MazeSlot` wrapper, which is the only module
   that imports `maze/Maze`, and which wraps it in a `<figure data-testid="maze">` whose caption
   states the task title and "step N of M".
3. WHEN `reducedMotion` is true, THE Maze SHALL set `data-animated="false"` on the wisp and the page
   SHALL declare no CSS animation or transition on it; the wisp keeps its position as a static
   highlight.
4. WHEN the trace has one macro, no findings, or a single step, THE Maze SHALL still render a valid
   `<svg>` rather than an empty box.
5. WHEN the trace has no recorded nodes, THE Maze SHALL render an `<svg>` whose `<title>` summary
   states zero rooms and no wisp.

_Implemented in:_ `apps/web/src/app/MazeSlot.tsx`, `apps/web/src/maze/Maze.tsx` (`MazeProps`),
`apps/web/src/maze/Maze.module.css` (animations only inside
`@media (prefers-reduced-motion: no-preference)` and `[data-animated='true']`).
_Covered by:_ `apps/web/src/maze/Maze.test.tsx`, `apps/web/tests/reduced-motion.pw.ts`.
Criterion 3.5 has no dedicated test.

### Requirement 4: The nonvisual trace

**User Story:** As a screen-reader or keyboard-only user, I want the run as text, so that the audit is
usable by the people it protects.

#### Acceptance Criteria

1. WHEN a trace is shown, THE Step_List SHALL render one `<li id="step-N">` per step inside
   `<ol id="trace-list" aria-labelledby="trace-heading">`, worded "Step N: <Key> → focus on '<name>'
   <role>[ in dialog '<x>']" with N from `trace.steps[].i`.
2. WHEN the cursor is on a step, THE Step_List SHALL set `aria-current="step"` on exactly that `<li>`.
3. WHEN a step's node is missing from the trace, THE Step_List SHALL print the node ID instead of an
   empty name or `undefined`, and a nameless control SHALL print its tag.
4. WHEN a step's focus has `visibleFocus === false` and is not the page body, THE Step_List SHALL
   append " — no visible focus indicator" to the sentence and show a decorative, `aria-hidden` ghost
   glyph before it.
5. WHEN a step is in the backwards-focus set (`backwards-wisp` spec), THE Step_List SHALL append
   " — focus jumped backwards" to the sentence.
6. WHEN a step's focus is the page body, THE Step_List SHALL word it "Step N: <Key> → focus is on the
   page itself (no control focused)" and append " — now on <url>" only when the recorded URL differs
   from the previous step's.
7. WHEN the cursor changes, THE Web_App SHALL NOT move keyboard focus.

_Implemented in:_ `apps/web/src/trace/stepText.ts` (`describeStep`), `apps/web/src/trace/StepList.tsx`,
`apps/web/src/trace/StepList.module.css`.
_Covered by:_ `apps/web/src/app/App.test.tsx` (nine steps in the plain-text format, `aria-current`),
`apps/web/src/trace/StepList.test.tsx` (ghost glyph is decoration), `apps/web/src/trace/stepText.test.ts`.
Criteria 4.3 and 4.6 have no dedicated test.

### Requirement 5: Live announcements

**User Story:** As a screen-reader user, I want to hear the step and any finding as it plays, so that
I follow the same story as the maze.

#### Acceptance Criteria

1. WHEN the cursor changes, THE Live_Region SHALL announce "Step N of M: <Key>. Focus is on '<name>',
   <role>[, in dialog '<x>']." followed by "No visible focus indicator." when the control draws none.
2. WHEN a step enters a finding's nodes from outside them, THE Live_Region SHALL append "Finding
   (<kind label>): <explanation>" using `finding.explanation` verbatim; WHEN the replay stays inside
   the same finding's nodes, THE Live_Region SHALL NOT repeat the finding.
3. WHEN the cursor stays on the same step, THE Web_App SHALL NOT re-announce it.
4. WHEN a task switch or "Show fix" happens, THE Live_Region SHALL announce the notice ("Showing the
   fixed trace for <label>." or "Showing <label>.") until the next replay action clears it.
5. THE Web_App SHALL expose exactly one polite status region for replay announcements, and it SHALL
   be visually hidden.
6. WHEN the cursor is past the end of the steps, THE Live_Region SHALL be empty.

_Implemented in:_ `apps/web/src/trace/stepText.ts` (`stepAnnouncement`), `apps/web/src/app/App.tsx`
(`announcement`, `notice`).
_Covered by:_ `apps/web/src/trace/stepText.test.ts` (enters / stays quiet / re-enters / past end),
`apps/web/src/app/App.test.tsx`, `apps/web/tests/replay.pw.ts`, `apps/web/tests/show-fix.pw.ts`.

### Requirement 6: Findings panel

**User Story:** As the person fixing the site, I want each finding as a heading with its reason and a
jump link, so that I can go straight to the evidence.

#### Acceptance Criteria

1. WHEN findings exist, THE Findings_Panel SHALL render each as an `<h3>` naming the kind label and
   container ("Keyboard trap in 'Join the Coven'"), followed by the trace's `explanation` as body text.
2. WHEN a finding is rendered, THE Findings_Panel SHALL offer a "Jump to step N" link (`href="#step-N"`)
   that moves the cursor to the first step visiting one of its nodes and pauses playback; WHEN no
   step visits any of its nodes (a `blocked` finding points at the initial focus position), THE link
   SHALL target step 1.
3. WHEN there are no findings, THE Findings_Panel SHALL say "No findings recorded for this task."
4. WHEN at least one control has no visible focus indicator, THE Findings_Panel SHALL state the count
   of distinct controls (not nodes) with "(WCAG 2.4.7)" and, when a step reaches one, a "Jump to
   first" link to the earliest such step.
5. WHEN `backwardsFocusSteps(trace)` is non-empty, THE Findings_Panel SHALL render a "Focus order
   hints" section stating the count and that it is a hint, not a finding.

_Implemented in:_ `apps/web/src/app/Findings.tsx`, `apps/web/src/trace/findings.ts`.
_Covered by:_ `apps/web/src/app/Findings.test.tsx` (summaries, jump), `apps/web/tests/keyboard.pw.ts`
("findings use h3 headings and Jump to step links move the current step").
Criteria 6.3 has no dedicated test.

### Requirement 7: Controls

**User Story:** As a keyboard-only viewer, I want to drive the replay without a mouse, so that the
demo proves its own claim.

#### Acceptance Criteria

1. THE Web_App SHALL expose Summon/Pause, Step back, Step forward, a Speed select (0.5×/1×/2×), Show
   fix, Try it yourself and a header "High contrast" toggle, each a native `<button>`, `<select>` or
   `<a>`.
2. WHEN a control is focused, THE Web_App SHALL show a visible focus indicator.
3. WHEN Space, ← or → is pressed with focus outside any interactive element, THE Web_App SHALL toggle
   or step the replay; WHEN a modifier key is held, an IME composition is active, or focus is inside
   a link, button, select, input, textarea, summary, ARIA widget or `[tabindex]` element, THE Web_App
   SHALL leave the key alone.
4. WHEN the user cues a step (Step back/forward, arrow, jump link), THE Web_App SHALL pause playback.
5. WHEN the speed select changes, THE Web_App SHALL change only the interval of the next tick
   (900 ms divided by the speed) and SHALL NOT move the cursor.
6. WHEN Summon is activated with the cursor on the last step, THE Web_App SHALL replay from step 1.
7. WHEN "Show fix" is activated, THE Web_App SHALL move focus to the task picker, announce the switch
   and select the fixed twin task, whose trace replaces the cursed one; Show fix SHALL be disabled
   when the current task has no fixed twin.
8. THE "Try it yourself" link SHALL open the fixture under `${BASE_URL}fixtures/` in a new tab with
   `rel="noopener noreferrer"` and a visually hidden "(opens … in a new tab)" note.
9. WHEN "High contrast" is toggled, THE Web_App SHALL set `data-theme` on `<html>` to
   `high-contrast` or `normal` and expose the state through `aria-pressed`, also while the task has
   no trace.
10. WHEN a different trace is selected, THE Web_App SHALL reset the cursor to 1 and pause.
11. THE Web_App SHALL clamp the cursor to `1..max(steps.length, 1)` and run one timer per step, never
    an interval.

_Implemented in:_ `apps/web/src/controls/ReplayControls.tsx`, `apps/web/src/controls/useReplay.ts`,
`apps/web/src/controls/useGlobalReplayKeys.ts`, `apps/web/src/controls/useHighContrast.ts`,
`apps/web/src/app/App.tsx`.
_Covered by:_ `apps/web/src/app/App.test.tsx` (Step forward, arrow keys, Space on a focused button,
Show fix, disabled controls), `apps/web/tests/replay.pw.ts`, `apps/web/tests/keyboard.pw.ts`
(including "Try it yourself opens the fixture in a new tab"), `apps/web/tests/show-fix.pw.ts`,
`apps/web/tests/task-picker.pw.ts`. Criteria 7.5, 7.6, 7.10 and 7.11 have no dedicated test.

### Requirement 8: The accessibility bar

**User Story:** As the team, we want an interface that would pass our own audit, so that the demo is
credible.

#### Acceptance Criteria

1. WHILE either theme is active, THE Web_App SHALL draw text with at least 4.5:1 contrast and large
   text and UI boundaries with at least 3:1, using colour tokens from `apps/web/src/theme/base.css`.
2. WHEN the page is operated keyboard-only, THE Web_App SHALL make every control reachable in logical
   order, provide the skip link, and render no element with a positive `tabIndex`.
3. WHEN axe-core (tags wcag2a, wcag2aa, wcag21a, wcag21aa) runs on the page in the default and the
   high-contrast theme, THE Web_App SHALL report zero serious or critical violations.
4. WHEN TabQuest explores the built page with `tasks/tabquest-ui.task.json` (goal text "Download
   requested: cursed-checkout.spec.ts"), THE dogfood run SHALL report zero `trap` and zero `blocked`
   findings.
5. WHILE `prefers-reduced-motion: reduce` is set, THE Web_App SHALL skip the load-time autoplay, run
   no wisp, fog or sconce animation, and still update the Step_List, the Live_Region and the
   findings.
6. WHEN meaning is conveyed, THE Web_App SHALL convey it by text or shape as well as colour.
7. WHEN the maze viewport overflows, THE Maze SHALL expose it as a focusable `role="group"` with an
   `aria-label` that names the room count and tells the reader to scroll inside it.

_Implemented in:_ `apps/web/src/theme/base.css`, `apps/web/src/maze/Maze.module.css`,
`apps/web/src/maze/Maze.tsx`, `tasks/tabquest-ui.task.json`, `.github/workflows/dogfood.yml`
(runs `scripts/dogfood.mjs`).
_Covered by:_ `apps/web/tests/a11y.pw.ts` (axe, both themes, default viewport),
`apps/web/tests/keyboard.pw.ts`, `apps/web/tests/focus-visible.pw.ts` (every Tab stop shows an
indicator), `apps/web/tests/reduced-motion.pw.ts`, `apps/web/src/app/autoplay.test.tsx`,
`.github/workflows/dogfood.yml`, axe at 360×640 in both themes in `apps/web/tests/haunted-settings.pw.ts`
("on a 360x640 phone", task 10.7, #126), and for 8.1 `apps/web/src/theme/tokens.test.ts` (drawn token pairs,
both themes) and `apps/web/tests/contrast.pw.ts` (focus rings and control edges, both themes; spec `ui-contrast`).
Criterion 8.7 has no dedicated test.

### Requirement 9: Static deployment (guardrail 4)

**User Story:** As a judge on the live URL, I want the app to work without a backend, so that the demo
cannot break during judging.

#### Acceptance Criteria

1. THE Web_App SHALL be a static bundle that loads bundled traces from `traces/{golden,sample}` at
   build time with no backend and no API keys, preferring a Golden_Trace over a Sample_Trace for the
   same task id.
2. WHEN the app replays a run, THE Web_App SHALL play back a trace recorded by real Playwright in CI,
   and SHALL NOT expose any in-browser exploration that fabricates one.
3. WHEN the app is deployed under a base path, THE Web_App SHALL resolve its fixture and asset URLs
   under `import.meta.env.BASE_URL`.
4. WHEN a task has no bundled trace, THE Web_App SHALL show "Not recorded yet." rather than a blank
   pane (Requirement 1.7).
5. IF two Golden_Traces exist for one task id, THEN THE Web_App SHALL keep the first and warn on the
   console.
6. THE Web_App SHALL generate the downloadable specs at build time (`prebuild`), so the Export
   button needs no request.

_Implemented in:_ `apps/web/src/trace/loadTraces.ts`, `apps/web/vite.config.ts`,
`apps/web/scripts/gen-specs.mjs`, `.github/workflows/deploy.yml`.
_Covered by:_ `apps/web/src/app/App.test.tsx` (no-recording state),
`apps/web/tests/judge-first-10s.pw.ts` (footer links resolve),
`apps/web/scripts/qa-live.mjs` (manual check of the deployed base path).
Criteria 9.1, 9.3 and 9.5 have no dedicated test. Showing an error state for an invalid trace is not
implemented (see the open questions in `design.md`).

### Requirement 10: Scope

**User Story:** As the team, we want the UI honest about limits, so that the entry does not overclaim.

#### Acceptance Criteria

1. THE Web_App SHALL describe its results as a bounded keyboard audit and SHALL NOT claim WCAG
   certification anywhere in the interface (banner, `index.html` description, How it works).
2. THE Web_App SHALL NOT offer arbitrary-URL scanning; the hosted app only replays bundled traces and
   embeds the bundled fixtures.
3. THE Judge_Headline SHALL scope its axe claim to "0 serious/critical WCAG A/AA violations" and SHALL
   NOT present a passing result as proof that a site is accessible.
4. WHEN a trace has `stats.truncated === true`, THE Web_App SHALL say that the run hit its bounds,
   adjacent to the findings.

_Implemented in:_ `apps/web/src/app/App.tsx`, `apps/web/src/app/JudgeHeadline.tsx`,
`apps/web/src/app/HowItWorks.tsx`, `apps/web/index.html`, and for 10.4 `apps/web/src/app/Findings.tsx`
(`truncated-note`).
_Covered by:_ `apps/web/src/app/JudgeHeadline.test.tsx`, and for 10.4
`apps/web/src/app/Findings.property.test.tsx` ("states next to the findings that a truncated run hit its
bounds", task 7.3, #126). No test asserts the banner text of 10.1 (task 20.1 open).

### Requirement 11: Testing

**User Story:** As a reviewer, I want the UI's claims checked by tests, so that an accessibility
regression fails CI.

#### Acceptance Criteria

1. WHEN the Playwright suite runs, THE suite SHALL exercise every control keyboard-only and assert
   focus, step changes and the Live_Region text.
2. WHEN axe runs in the suite, THE suite SHALL expect zero serious and critical violations in both
   themes.
3. WHEN the reduced-motion emulation is active, THE suite SHALL assert no CSS animation or transition
   runs during replay.
4. THE suite SHALL run Chromium only, with `reducedMotion: 'reduce'` as the default so step
   assertions are about a still page, and SHALL override it to `no-preference` only to test autoplay.
5. THE Web_App's pure modules (`layout`, `reveal`, `stepText`, `invisibleFocus`, `backwardsFocus`,
   `judgeOutcome`, `tourFacts`, `possess/describe`, `possess/pathReducer`) SHALL have colocated Vitest
   tests.
6. WHEN the backwards-focus detector runs on generated inputs, THE tests SHALL use fast-check with 200
   runs (`apps/web/src/trace/backwardsFocus.test.ts`).
7. No test SHALL be skipped, and no test SHALL synchronise with a fixed sleep.

_Implemented in:_ `apps/web/playwright.config.ts`, `apps/web/tests/*.pw.ts`, `apps/web/src/**/*.test.{ts,tsx}`.
_Covered by:_ the suites themselves. Criterion 11.7 holds: `apps/web/tests/judge-first-10s.pw.ts`
waits on state instead of `page.waitForTimeout`, and the conditional skips in `ghosts.pw.ts` and
`show-fix.pw.ts` became precondition assertions (task 10.5, b88f1d1, #132). Generated-trace rendering
properties for the Step_List, Findings_Panel and maze are in `StepList.property.test.tsx`,
`Findings.property.test.tsx` and `Maze.property.test.tsx` (fast-check, 200 runs, task 10.3, #126).

### Requirement 12: Maze scaled layout

**User Story:** As a judge viewing a real recorded trace with dozens of focus positions, I want the
maze to stay readable, so that the trap is findable without a wall of tiles.

#### Acceptance Criteria

1. THE Maze SHALL compute geometry in a pure function (`layoutMaze`): the same trace in yields the
   same coordinates, with no DOM measurement and no randomness.
2. WHEN several macros share a URL and the same open dialogs, THE Maze SHALL draw them as one room
   with one variant per macro, and label two rooms with the same name by the last URL path segment or
   an ordinal.
3. THE Maze SHALL draw every variant the replay stands in, and fill the room up to two variants with
   the nearest unvisited ones; WHEN more variants exist, THE Maze SHALL fold them into a badge
   "<n> more Tab loop(s) · <n> focus stops not shown" that keeps a `<title>` for every folded node.
4. THE Maze SHALL show only the rooms the replay walks into plus any room holding a finding, and
   SHALL render a "Show full graph" button (`aria-expanded`, `aria-controls`) that reveals every room
   and variant and states in a hint which of the two views is on.
5. WHEN the trace changes, THE Maze SHALL reset "Show full graph" to collapsed.
6. THE Maze SHALL wrap a tile name at 17 characters per line without ellipsis, growing the row height
   to fit up to 12 lines.
7. WHEN the cursor moves, THE Maze SHALL scroll the maze viewport (and no other scroll container, in
   particular not the document) to bring the wisp's tile into view, using `behavior: 'auto'` under
   reduced motion and `'smooth'` otherwise.
8. THE Maze SHALL keep the viewport at the layout's natural width and scroll inside it rather than
   shrinking the type.
9. THE Maze SHALL order rooms breadth-first from the start node's room, so the story reads from the
   start, and draw connectors labelled with the keys that join rooms.
10. THE Maze SHALL state in the `<svg>` title the room count, focus-position count, ghost count,
    folded-loop count and per-kind finding counts, all derived from the trace.

_Implemented in:_ `apps/web/src/maze/layout.ts`, `apps/web/src/maze/Maze.tsx`,
`apps/web/src/maze/reveal.ts`.
_Covered by:_ `apps/web/src/maze/layout.test.ts`, `apps/web/src/maze/Maze.test.tsx` (scrolls the pane
and never calls `scrollIntoView`), `apps/web/src/maze/reveal.test.ts`,
`apps/web/tests/maze-legibility.pw.ts` (mobile viewport: pane scroll, wisp room in view, full-graph
toggle off by default, labels drawn in full).

### Requirement 13: Ghosts, controls with no visible focus indicator

**User Story:** As a sighted keyboard user, I want to know where the page gives me no focus ring, so
that I do not lose my place.

#### Acceptance Criteria

1. THE Web_App SHALL count a control with no visible focus indicator once per control, identified by
   recorded URL plus selector (role and name when the selector is empty or `body`), not once per macro
   state, and SHALL exclude the page body.
2. WHEN a tile's focus has `visibleFocus === false` and is not the body, THE Maze SHALL draw it faded
   with a ghost glyph (decorative, `aria-hidden`) and add "no visible focus indicator" to its `<title>`.
3. THE Web_App SHALL NOT add a `FindingKind` for this condition; the count is a stat derived from
   `FocusSnapshot.visibleFocus`, and `packages/core/src/types.ts` stays unchanged.

_Implemented in:_ `apps/web/src/trace/invisibleFocus.ts`, `apps/web/src/maze/layout.ts` (`tileText`),
`apps/web/src/maze/Maze.tsx` (`ghostMark`), `apps/web/src/trace/StepList.tsx`,
`apps/web/src/app/Findings.tsx`.
_Covered by:_ `apps/web/src/trace/invisibleFocus.test.ts`, `apps/web/src/trace/StepList.test.tsx`,
`apps/web/src/app/Findings.test.tsx`, `apps/web/tests/ghosts.pw.ts`.

### Requirement 14: Backwards focus hint (see the `backwards-wisp` spec)

**User Story:** As a keyboard user, I want to be told where focus jumped against reading order, so
that a confusing tab order shows up in the audit.

#### Acceptance Criteria

1. THE Web_App SHALL surface the output of `backwardsFocusSteps(trace)` in four places: the step
   sentence (Requirement 4.5), the Findings_Panel hint (Requirement 6.5), an arrow glyph on the
   source and destination tiles in the maze, and the axe-clean `<title>` "Focus jumped backwards".
2. THE maze arrow SHALL be decorative (`aria-hidden`), static (no transition or animation) and paired
   with the step text, so reduced motion needs no override.
3. THE hint SHALL state that it is a hint about focus order, not a finding.

Detection rules (reading order, skip conditions, wrap-around) are Requirements 1 and 2 of
`.kiro/specs/backwards-wisp/requirements.md` and are not repeated here.

_Implemented in:_ `apps/web/src/trace/backwardsFocus.ts`, `apps/web/src/trace/stepText.ts`,
`apps/web/src/app/Findings.tsx`, `apps/web/src/maze/Maze.tsx` (`BackwardsArrow`).
_Covered by:_ `apps/web/src/trace/backwardsFocus.test.ts` (unit and fast-check),
`apps/web/src/app/Findings.test.tsx`, `apps/web/tests/a11y.pw.ts` (axe with the hint present),
`apps/web/tests/reduced-motion.pw.ts` (arrow has no animation), `apps/web/scripts/smoke-backwards.mjs`.

### Requirement 15: Possess the wisp (the visitor's own path)

**User Story:** As a judge, I want to press keys in the real fixture and watch my own trail, so that I
feel the trap before TabQuest names it.

#### Acceptance Criteria

1. THE Possess_Panel SHALL present itself as "Your path, not an audit" and SHALL state that nothing is
   synthesised: the panel only listens for focus moving.
2. WHEN the disclosure opens, THE Possess_Panel SHALL embed the current task's fixture from
   `${BASE_URL}fixtures/…` in an iframe, listen for `focusin` in its same-origin document, and append
   "Your step N: focus on <role> "<name>"[ in dialog "<x>"]" to a polite ordered list.
3. THE Possess_Panel SHALL NOT dispatch any key event into the fixture.
4. WHEN the same control repeats within one dialog, THE Possess_Panel SHALL state "You're stuck in
   <dialog>: no keyboard exit" and clear the statement when focus leaves the dialog.
5. THE Possess_Panel SHALL bound the path at 400 stops.
6. WHEN Escape is pressed twice (key repeat ignored, no modifier), THE Possess_Panel SHALL close the
   disclosure, clear the path and move focus to its summary; WHEN the first Escape is pressed, THE
   fixture SHALL receive it unchanged and the panel SHALL announce "Press Escape once more to leave
   the demo."
7. WHEN focus moves to a control outside the iframe, THE Possess_Panel SHALL disarm the first Escape.
8. THE Possess_Panel SHALL render a "Leave the fixture" button before the iframe, so Shift+Tab from
   inside the fixture reaches a keyboard exit.
9. WHEN the task changes, THE Possess_Panel SHALL swap the fixture and the Escape note and clear the
   captured path.
10. THE Possess_Panel SHALL give the iframe a `title`, and SHALL draw a decorative mini corridor of
    the last 12 stops that is `aria-hidden` and duplicates the list.

_Implemented in:_ `apps/web/src/possess/PossessPanel.tsx`, `apps/web/src/possess/describe.ts`,
`apps/web/src/possess/pathReducer.ts`, `apps/web/src/possess/possess.css`.
_Covered by:_ `apps/web/src/possess/describe.test.ts`, `apps/web/src/possess/pathReducer.test.ts`,
`apps/web/tests/possess.pw.ts`, `apps/web/tests/possess-audit.pw.ts`.
This panel is consistent with guardrail 4: it is the visitor's real keyboard, not an in-browser
exploration. Criteria 15.5 to 15.7 and 15.10 are covered only indirectly by the Playwright flows.

### Requirement 16: Judges' tour

**User Story:** As a judge, I want a 60-second guided path, so that I find the trap without
instructions.

#### Acceptance Criteria

1. THE Judges_Tour SHALL be a native `<details data-testid="judges-tour" open>` with the summary "For
   judges: 60-second tour" and four list items (pick Cursed Checkout, press Summon, the trap, Show
   fix), and links to the repository and the fixtures.
2. THE Judges_Tour SHALL quote the step where focus enters the trap's dialog, and the step and control
   name of the first Escape that stays inside it, taken from the bundled cursed trace by `tourFacts`.
3. IF the cursed trace has no trap finding, THEN THE Judges_Tour SHALL describe the trap without any
   step number.
4. WHERE no fixed trace is bundled, THE Judges_Tour SHALL say the recording is missing and SHALL NOT
   promise a fixed replay.

_Implemented in:_ `apps/web/src/app/JudgesTour.tsx`, `apps/web/src/app/JudgesTour.module.css`,
`apps/web/src/trace/tourFacts.ts`.
_Covered by:_ `apps/web/src/app/JudgesTour.test.tsx`, `apps/web/src/trace/tourFacts.test.ts`,
`apps/web/src/app/App.test.tsx`, `apps/web/tests/judges-tour.pw.ts`.

### Requirement 17: Judge headline and first ten seconds

**User Story:** As a judge, I want one verdict line and a replay that starts itself, so that I see the
product in ten seconds.

#### Acceptance Criteria

1. THE Judge_Headline SHALL read "This checkout: axe ✓ 0 serious/critical WCAG A/AA violations ·
   Keyboard user <verdict>", where the verdict is "✓ the order completes[ in N keys]", "✗ can't place
   an order[ — stuck after N keys]" or "? no recorded outcome captured for this task".
2. THE verdict and N SHALL derive from the bundled traces (`recordedOutcome`): a `completed` finding
   gives completion with `replay.length` keys; a `trap` gives non-completion with its `replay.length`;
   a `blocked` finding gives non-completion without keys; otherwise no verdict is invented.
3. WHILE the fixed task is selected and its trace has a `completed` finding with keys, THE
   Judge_Headline SHALL append "✓ Fixed: Task completed in N keys".
4. WHEN the page loads on Cursed Checkout with a bundled trace and no reduced-motion preference, THE
   Web_App SHALL start the replay once without moving keyboard focus; WHILE reduced motion is
   requested, THE Web_App SHALL load on step 1, paused.
5. THE "0 serious/critical" figure in the Judge_Headline is a fixed string, not a trace value (see the
   open questions in `design.md`).

_Implemented in:_ `apps/web/src/app/JudgeHeadline.tsx`, `apps/web/src/trace/judgeOutcome.ts`,
`apps/web/src/app/App.tsx` (autoplay effect).
_Covered by:_ `apps/web/src/app/JudgeHeadline.test.tsx`, `apps/web/src/trace/judgeOutcome.test.ts`,
`apps/web/src/app/autoplay.test.tsx`, `apps/web/tests/judge-first-10s.pw.ts`.

### Requirement 18: Export test

**User Story:** As the person fixing the site, I want the finding as a Playwright test, so that the fix
stays fixed.

#### Acceptance Criteria

1. THE Web_App SHALL render an "Export test" section with a button that downloads
   `<task-id>.spec.ts` as `text/typescript` through an object URL, with no request.
2. WHERE the bundled trace is a Golden_Trace, THE note SHALL say the test asserts the desired
   behaviour and fails on the cursed page; WHERE it is a Sample_Trace, THE note SHALL say it pins the
   sample's recorded keys.
3. WHEN the button is activated, THE Web_App SHALL write "Download requested: <file name>" into an
   always-mounted `role="status"` element scoped to the task that produced it.
4. IF the task has no trace or no generated spec, THEN THE button SHALL be disabled and the note SHALL
   say why.

_Implemented in:_ `apps/web/src/app/ExportTest.tsx`, `apps/web/src/trace/specs.ts`,
`apps/web/src/trace/specs.generated.ts` (committed output of `apps/web/scripts/gen-specs.mjs`).
_Covered by:_ `apps/web/tests/export-status.pw.ts`, `tasks/tabquest-ui.task.json` (the goal text is
this status line), `.github/workflows/dogfood.yml`.

### Requirement 19: How it works

**User Story:** As a judge, I want the four-step flow and the differentiators on the page, so that the
entry explains itself.

#### Acceptance Criteria

1. THE Web_App SHALL render a "How it works" section with the four steps Define task, Explore, Map
   the maze, Replay and fix, and a "What makes TabQuest different" list of five items.
2. THE section SHALL say that the banner is not a WCAG certification and SHALL NOT claim coverage of
   any site TabQuest was not pointed at.

_Implemented in:_ `apps/web/src/app/HowItWorks.tsx`.
_Covered by:_ none. One sentence ("explicit budgets are printed with each trace") is not confirmed by
the code; see the open questions in `design.md`.
