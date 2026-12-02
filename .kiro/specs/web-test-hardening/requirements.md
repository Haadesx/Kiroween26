# Requirements Document

## Introduction

`apps/web` already has 190 Vitest tests and 37 Playwright tests (issue #118 baseline on
`kiro/web-tests`, from `dev`). This spec audits that coverage feature by feature, names the
behaviour no test pins today, and adds the missing tests. It changes no app code unless a new test
exposes a real bug; each bug found gets a bugfix requirement here (Requirement 18) before the fix.

Scope: `apps/web/src/**` (unit and component tests, colocated) and `apps/web/tests/**` (Playwright).
Out of scope: `packages/**`, `apps/fixtures/**`, the frozen `types.ts`.

## Coverage audit

"Unit" = pure-module Vitest, "Comp" = Testing Library in jsdom, "E2E" = Playwright on the built page.

| Feature | Covered by (before this spec) | Untested behaviour (gap → requirement) |
|---|---|---|
| Maze rooms, variants, sigils | Unit `maze/layout.test.ts` (sample + hand-built grouped traces, folding, connectors, blocked text, labels); Comp `maze/Maze.test.tsx` (titles, every marker kind, variants, folded titles, loop exits, full-graph toggle); E2E `maze-legibility.pw.ts` (mobile scroll, toggle, labels) | Only hand-picked traces: no generated-trace check that every node is drawn as a tile or a folded title, that every tile sits inside its room, that every step node is drawn, or that `wrapLabel` lines stay within the width (R7, R8). `nodeAtStep`/`trailNodes` clamping untested (R7). No E2E proves the Haunted Settings demo beat: a warded circle and zero trap markers (R16) |
| Invisible-focus ghosts | Unit `trace/invisibleFocus.test.ts`; Comp `StepList.test.tsx`, `Findings.test.tsx`, `Maze.test.tsx`; E2E `ghosts.pw.ts` | No property that the control list covers exactly the non-visible, non-body nodes, once each, sorted by first step with minimal `firstStep` (R4) |
| Backwards wisp | Unit `backwardsFocus.test.ts` (examples + Properties 1-10), `stepText.test.ts`; Comp `Findings.test.tsx`, `Maze.test.tsx`; E2E `keyboard.pw.ts`, `reduced-motion.pw.ts`, `a11y.pw.ts` | None found |
| Possess the wisp (visitor mode) | Unit `possess/describe.test.ts`, `possess/pathReducer.test.ts` (examples); E2E `possess.pw.ts`, `possess-audit.pw.ts`, `judge-first-10s.pw.ts` (copy follows task) | No component test: iframe mounted only while open, Leave returns focus to the summary, per-task Escape copy (R12). Reducer invariants only by example (R12) |
| Judges tour | Unit `tourFacts.test.ts`; Comp `JudgesTour.test.tsx`, `App.test.tsx`; E2E `judges-tour.pw.ts` | No generated-trace property for `tourFacts`: null iff no trap, entry is the first step inside, Escape step never precedes entry (R5) |
| Judge verdict strip | Unit `judgeOutcome.test.ts`; Comp `JudgeHeadline.test.tsx`; E2E `judge-first-10s.pw.ts` | Precedence completed > trap > blocked only by example (R6) |
| Findings panel incl. hints | Comp `Findings.test.tsx` (hint summaries only), `App.test.tsx` (sample trap heading, jump, announce); E2E `keyboard.pw.ts` (h3, jump) | No direct test of one `<h3>` per finding with the verbatim explanation, the empty-state sentence, a jump link for a finding no step visits, a zero-step trace, or the truncation sentence (Req 10.4 of haunted-ui). `findingStep`/`findingHeading` have no unit test (R3) |
| Step text + aria-live | Unit `stepText.test.ts`; Comp `StepList.test.tsx`, `App.test.tsx`; E2E `replay.pw.ts` | Missing-node fallback (haunted-ui Req 4.3) untested; no property for list length / single `aria-current`; "Step i of n" form, silence for cursor 0, and "finding clause iff the step enters it" only by example (R1, R2) |
| Replay controls + global keys | Comp `App.test.tsx` (Step forward, arrows, Space, Space on button, Show fix); E2E `keyboard.pw.ts`, `replay.pw.ts`, `judge-first-10s.pw.ts` | `useReplay` has no direct test: clamping, Summon at the end restarts, one step per tick scaled by speed, speed change keeps the cursor, a new trace resets (R9). `useGlobalReplayKeys`: modifier keys, `defaultPrevented`, IME composition and form fields untested (R10). E2E: arrows from main, modified arrows ignored, speed change keeps the step, Step forward clamps at the last step, Jump link pauses and announces (R15). `ReplayControls` disabled state has no component test (R13) |
| High contrast | Comp `App.test.tsx`; E2E `a11y.pw.ts` (default task, desktop), `keyboard.pw.ts` | axe never runs on the Haunted Settings or fixed task, nor at 360x640 (haunted-ui Property 8) (R16) |
| Reduced motion | Comp `Maze.test.tsx` (animates only when allowed), `autoplay.test.tsx`; E2E `reduced-motion.pw.ts`, `judge-first-10s.pw.ts` | `usePrefersReducedMotion` never tested against a change event (R11); the list and findings being identical with and without reduced motion (haunted-ui Property 6) untested (R8) |
| Export test | Comp `App.test.tsx` (Blob download, disabled with no trace); E2E `export-status.pw.ts` | `ExportTest` note wording for golden vs sample, status scoped to its task at component level, `specBlob` MIME (R13) |
| Task picker | Comp `App.test.tsx`; E2E `task-picker.pw.ts`, `show-fix.pw.ts` | `isTaskId`, `getTask` on an unknown id, `getFixedTask`, golden-over-sample precedence, and `provenanceLine` wording have no unit test (R14) |

Observations outside this spec's remit (reported, not changed): `tests/judge-first-10s.pw.ts` uses
`page.waitForTimeout` twice (lines 96, 111), against the tech steering; `tests/show-fix.pw.ts:78`
and `tests/ghosts.pw.ts` contain a conditional `test.skip` (the show-fix one skips in this build);
`src/maze/Maze.test.tsx` repeats the "show full graph toggle" and "tile labels are shown in full"
describe blocks.

## Glossary

- **enters**: a step enters a finding when it visits one of the finding's nodes and the previous
  step does not (or there is no previous step).
- **generated trace**: a `Trace` built by a fast-check arbitrary from `syntheticTrace`-style inputs.

## Requirements

### Requirement 1 - Step sentence and announcement

**User Story:** As a screen-reader user, I want every step worded the same way, so that the list and
the live region never print junk.

#### Acceptance Criteria

1. WHEN a step's node is absent from `trace.nodes`, THEN `describeStep` SHALL use the node ID as the
   name and `unknown` as the role, and its text SHALL NOT contain `undefined`.
2. WHEN any step of a generated trace is described, THEN the text SHALL start with
   `Step <i>: <key> ` and SHALL NOT contain `undefined`.
3. WHEN the cursor is outside `1..steps.length`, THEN `stepAnnouncement` SHALL return the empty string.
4. WHEN the cursor is inside `1..steps.length`, THEN the announcement SHALL start with
   `Step <i> of <n>: <key>.`.
5. WHEN a step is announced, THEN the announcement SHALL contain
   `Finding (<label>): <explanation>` for exactly the findings that step enters, with the
   explanation verbatim.

### Requirement 2 - Trace list

**User Story:** As a keyboard user, I want the list to be the trace, so that nothing is lost.

#### Acceptance Criteria

1. WHEN a generated trace is rendered at any cursor in `1..n`, THEN the list SHALL have exactly `n`
   items, item `k` SHALL read `describeStep(...).text` with `id="step-<i>"`, and exactly one item
   SHALL carry `aria-current="step"`: the cursor's.

### Requirement 3 - Findings panel

**User Story:** As the person fixing the site, I want every finding as a heading with its evidence
and a link that always resolves.

#### Acceptance Criteria

1. WHEN findings exist, THEN the panel SHALL render one `<h3>` per finding with `findingHeading`
   text, followed by a paragraph equal to the finding's explanation.
2. WHEN a finding is rendered for a trace with steps, THEN its jump link SHALL target `#step-N`,
   where N is the first step visiting one of its nodes or 1 when none does, and activating it SHALL
   call `onJumpToStep(N)`.
3. WHEN there are no findings, THEN the panel SHALL say "No findings recorded for this task."
4. WHEN `findingStep` is computed, THEN it SHALL be in `1..max(n,1)` and, when it is not the
   fallback, the step it names SHALL visit one of the finding's nodes and no earlier step SHALL.
5. WHEN `findingHeading` is computed, THEN it SHALL be the kind label, plus ` in '<container>'` when
   the finding names a container.

### Requirement 4 - Invisible-focus controls

#### Acceptance Criteria

1. WHEN `invisibleFocusNodes` runs on a generated trace, THEN every node with `visibleFocus: false`
   and `isBody: false` SHALL appear in exactly one control, and no other node SHALL appear.
2. WHEN controls are returned, THEN they SHALL be ordered by `firstStep` ascending with unvisited
   (`null`) controls last, and each `firstStep` SHALL be the earliest 1-based step visiting any of
   its nodes.

### Requirement 5 - Tour facts

#### Acceptance Criteria

1. WHEN the trace has no `trap` finding, THEN `tourFacts` SHALL return null; otherwise it SHALL not.
2. WHEN `enterStep` is not null, THEN that step SHALL be inside the trap and no earlier step SHALL be.
3. WHEN `escapeStep` is not null, THEN that step SHALL be an Escape inside the trap, and `enterStep`
   SHALL be non-null and not greater than it.

### Requirement 6 - Judge verdict precedence

#### Acceptance Criteria

1. WHEN a trace has a `completed` finding, THEN `recordedOutcome` SHALL report `canOrder: true` with
   that finding's replay length, whatever else is present; otherwise a `trap` SHALL win over
   `blocked`, and a trace with neither SHALL report `kind: null`.

### Requirement 7 - Maze layout invariants

#### Acceptance Criteria

1. WHEN `nodeAtStep(trace, s)` is called with `s <= 0`, THEN it SHALL return `findStartNode(trace)`;
   WHEN `s` exceeds the step count, THEN it SHALL return the last step's node.
2. WHEN `trailNodes(trace, s)` is called, THEN it SHALL return the nodes of the first
   `clamp(s-1, 0, n)` steps in order.
3. WHEN `wrapLabel(value, maxChars, maxLines)` is called with `maxChars >= 2`, THEN it SHALL return
   between 1 and `maxLines` lines, each at most `maxChars` characters; WHEN no line holds an
   ellipsis, THEN the lines joined by a space SHALL equal `clean(value)`.
4. WHEN `layoutMaze` lays out a generated trace, THEN every node SHALL be a tile or a folded entry
   (not both), every step node SHALL be a tile, every tile SHALL lie inside its room, every room
   inside the view box, and two calls SHALL produce identical coordinates.

### Requirement 8 - Maze accessibility on generated traces

#### Acceptance Criteria

1. WHEN a generated trace is rendered with the full graph open, THEN the `<svg>` SHALL have
   `role="img"`, `aria-describedby="trace-list"`, a non-empty `<title id="maze-title">`, and every
   node SHALL be drawn with a non-empty `<title>`.
2. WHEN it is rendered at step `s`, THEN the wisp SHALL sit on `nodeAtStep(trace, s)`, and
   `data-animated` SHALL be `false` exactly when `reducedMotion` is true.
3. WHEN reduced motion is on, THEN the trace list and the findings panel SHALL render the same text
   and the same `aria-current` as with it off.

### Requirement 9 - Replay clock

#### Acceptance Criteria

1. WHEN any sequence of `next`, `prev`, `goToStep`, `toggle`, `setSpeed` and clock ticks is applied,
   THEN the cursor SHALL stay in `1..max(n,1)`, and after `next`, `prev` or `goToStep` playback SHALL
   be paused.
2. WHEN playing, THEN the cursor SHALL advance by one per `900 / speed` ms and stop at the last step.
3. WHEN Summon is pressed on the last step, THEN the replay SHALL restart from step 1.
4. WHEN the speed changes, THEN the cursor SHALL NOT move.
5. WHEN the trace changes, THEN the cursor SHALL reset to 1 and playback SHALL pause.
6. WHEN `toSpeed` reads a string, THEN `'0.5'` and `'2'` SHALL map to themselves and anything else
   to 1.

### Requirement 10 - Global replay keys

#### Acceptance Criteria

1. WHEN ArrowRight, ArrowLeft or Space is pressed with focus on a non-interactive element, THEN
   `next`, `prev` or `toggle` SHALL run and the default SHALL be prevented.
2. WHEN Ctrl, Alt or Meta is held, the event was already `defaultPrevented`, or an IME composition is
   in progress, THEN no replay callback SHALL run.
3. WHEN the target is (or is inside) a button, link, select, input or textarea, THEN no replay
   callback SHALL run.

### Requirement 11 - Reduced-motion preference

#### Acceptance Criteria

1. WHEN the `(prefers-reduced-motion: reduce)` media query reports a change, THEN
   `usePrefersReducedMotion` SHALL return the new value.

### Requirement 12 - Possess the wisp

#### Acceptance Criteria

1. WHEN any sequence of stops is added, THEN the path SHALL hold `min(count, PATH_LIMIT)` stops, the
   earlier state SHALL be unchanged, and `stuckDialog` SHALL be null unless the last stop is in that
   dialog.
2. WHEN the panel first renders, THEN no iframe SHALL be mounted; WHEN its summary is opened, THEN the
   iframe SHALL mount with a descriptive title; WHEN "Leave the fixture" is activated, THEN the
   iframe SHALL unmount and focus SHALL move to the summary.
3. WHEN the task changes, THEN the Escape note SHALL describe that task's own Escape behaviour.

### Requirement 13 - Controls and export at component level

#### Acceptance Criteria

1. WHEN `ReplayControls` has no trace, THEN Summon, Step back, Step forward and Speed SHALL be
   disabled and the hint SHALL say why; WHEN there is no fixed task, THEN Show fix SHALL be disabled;
   "Try it yourself" SHALL open in a new tab with `rel` containing `noreferrer`.
2. WHEN `ExportTest` renders a golden trace, THEN its note SHALL say the test fails on the cursed page
   and passes after the fix; for a sample it SHALL say it pins the sample's keys.
3. WHEN `specBlob` builds the download, THEN its MIME type SHALL be `SPEC_MIME`.

### Requirement 14 - Task data and provenance

#### Acceptance Criteria

1. `isTaskId` SHALL accept exactly the three task ids; `getTask` SHALL throw a readable error on an
   unknown id; `getFixedTask` SHALL return the fixed twin only for `cursed-checkout`.
2. WHEN a golden trace exists for a task, THEN `getTrace` SHALL return it with `source: 'golden'`.
3. `provenanceLine` SHALL name real Playwright in CI, the browser and the press count for a golden
   trace, and SHALL say "hand-written sample" for a sample.

### Requirement 15 - Keyboard replay flows on the built page

#### Acceptance Criteria

1. WHEN focus is in main and ArrowRight/ArrowLeft are pressed, THEN the current step SHALL move by one
   and the live region SHALL announce it; WHEN Control or Alt is held, THEN the step SHALL NOT move.
2. WHEN the speed select is changed by keyboard, THEN the current step SHALL NOT change.
3. WHEN Step forward is pressed on the last step, THEN the current step SHALL stay the last one.
4. WHEN a finding's Jump link is activated by keyboard, THEN the current step SHALL be its step,
   Summon SHALL show (paused), and the live region SHALL announce that step.

### Requirement 16 - Demo beats and axe breadth

#### Acceptance Criteria

1. WHEN Haunted Settings is selected, THEN the maze SHALL show an `intentional-loop` marker and no
   `trap` marker, and the findings panel SHALL have an "Intentional loop" heading and no
   "Keyboard trap" heading.
2. WHEN axe runs on Haunted Settings and the fixed checkout in both themes, and on the default task at
   360x640 in both themes, THEN serious and critical violations SHALL be zero.

### Requirement 17 - Test quality

#### Acceptance Criteria

1. Every property test SHALL run with `numRuns: 200` or more.
2. No new test SHALL use a fixed sleep, `test.skip`, `it.todo` or an empty body; clock-driven unit
   tests SHALL use Vitest fake timers.
3. At least three new tests SHALL be shown to fail against a deliberately broken implementation, and
   the implementation SHALL be restored afterwards.

### Requirement 18 - Bugfix: findings panel misses two accepted haunted-ui criteria

Found by the new tests in `src/app/Findings.property.test.tsx` (both failed against `dev`):

- **Bug 18a (zero-step jump link).** `Findings` always renders "Jump to step N". For a trace with zero
  steps `findingStep` falls back to 1, so the link points at `#step-1`, which does not exist: the
  list is empty. haunted-ui Property 4 says a zero-step trace renders no jump links at all.
  Observed: `expected [ <a class="jump-link" …> ] to have a length of +0 but got 1`.
- **Bug 18b (truncation not stated).** `trace.stats.truncated` is read nowhere in `apps/web/src`, so a
  run that hit its exploration bounds looks complete, and "No findings recorded" reads as a clean
  result. haunted-ui Req 10.4 requires the bounds to be stated next to the findings; guardrail 1
  and the product wording ("never promise ... a full audit") make it a correctness bug, not polish.
  None of the four bundled traces is truncated today, so the demo is unaffected.

#### Acceptance Criteria

1. WHEN a trace has zero steps, THEN the findings panel SHALL render each finding's heading and
   explanation and SHALL NOT render a "Jump to step" link.
2. WHEN `trace.stats.truncated` is true, THEN the findings panel SHALL show a sentence
   (`data-testid="truncated-note"`) saying the run hit its exploration bounds and that findings past
   them are not covered; WHEN it is false, THEN no such sentence SHALL render.
3. The fix SHALL be limited to `src/app/Findings.tsx`; no other behaviour SHALL change.
