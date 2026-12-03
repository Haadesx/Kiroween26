# Design Document

## Overview

The web app is a single static React 19 page that renders a bundled `Trace`. There is no backend and
no in-browser exploration: `src/trace/loadTraces.ts` globs `traces/{golden,sample}/*.trace.json` at
build time (`import.meta.glob`, eager, golden wins over sample), so the deployed page carries its
evidence with it (AT7). The hosted demo therefore replays traces recorded by real Playwright in CI
(guardrail 4). The one live element, "Possess the wisp", watches the visitor's own keystrokes in a
same-origin iframe of a bundled fixture and never dispatches a key event.

Three ideas keep the UI honest:

1. **One replay clock.** `useReplay` owns `cursor` (1-based index into `trace.steps`), `playing` and
   `speed`. The maze, the list, the live region and the findings all read the same cursor, so nothing
   can disagree about which step is on screen.
2. **One sentence builder.** `describeStep` in `src/trace/stepText.ts` is the only place the step
   sentence is produced; `stepAnnouncement` (same file) builds the live-region wording from it.
3. **One maze seam.** `MazeSlot` is the only module that imports `src/maze/Maze`, behind exactly
   `{ trace, step, reducedMotion }`.

Every number the UI prints (step counts, key counts, finding counts, tour step numbers) is read from
the Trace by a pure helper (`recordedOutcome`, `tourFacts`, `stepAnnouncement`, `layoutMaze`'s
summary). Two strings are not: the Judge_Headline's "0 serious/critical" axe figure and the
How it works claim about printed budgets (see Open questions).

The audited state (2026-12-02, branch `kiro/spec-sync`): all of `src/app`, `src/controls`,
`src/maze`, `src/possess`, `src/theme` and `src/trace` is merged; nothing in this document describes
an unmerged branch any more.

## Architecture

```mermaid
flowchart TD
  HTML["index.html"] --> MAIN["main.tsx"]
  MAIN --> APP["app/App.tsx"]
  LT["trace/loadTraces.ts (import.meta.glob)"] --> APP
  SPECS["trace/specs.generated.ts (gen-specs.mjs, prebuild)"] --> EXPORT["app/ExportTest"]

  APP --> TOUR["app/JudgesTour (tourFacts)"]
  APP --> PICK["task picker (TASKS)"]
  APP --> HEAD["app/JudgeHeadline (recordedOutcome)"]
  APP --> HOOK["controls/useReplay(trace)"]
  APP --> CTRL["controls/ReplayControls"]
  APP --> MAZE["app/MazeSlot {trace, step, reducedMotion}"]
  MAZE --> MAZEI["maze/Maze + layout.ts + reveal.ts"]
  APP --> LIST["trace/StepList {trace, currentStep}"]
  APP --> LIVE["role=status aria-live=polite"]
  APP --> FIND["app/Findings {trace, onJumpToStep}"]
  APP --> POSS["possess/PossessPanel {taskId}"]
  APP --> EXPORT
  APP --> HOW["app/HowItWorks"]

  STEP["trace/stepText (describeStep, stepAnnouncement)"] --> LIST
  STEP --> LIVE
  INV["trace/invisibleFocus"] --> STEP
  INV --> FIND
  BACK["trace/backwardsFocus"] --> STEP
  BACK --> FIND
  BACK --> MAZEI
  RM["trace/usePrefersReducedMotion"] --> APP
  HC["controls/useHighContrast"] --> APP
  KEYS["controls/useGlobalReplayKeys"] --> APP

  LIST -. "id=trace-list" .-> MAZEI
  FIND -. "href=#step-N" .-> LIST
```

Data flows one way: trace → cursor → {maze, list, live region}. Every replay control mutates the
cursor through `useReplay` and pauses playback, so a hand-stepped demo cannot be overtaken by the
clock. `App` is the only owner of state: selected task, replay clock, theme, live-region notice and
reduced-motion preference.

## Components and Interfaces

```ts
// src/controls/useReplay.ts
export type Speed = 0.5 | 1 | 2;
export interface Replay {
  cursor: number;              // 1-based index into trace.steps
  playing: boolean;
  speed: Speed;
  toggle: () => void;
  play: () => void;            // start without toggling (autoplay cannot pause a running replay)
  next: () => void;
  prev: () => void;
  goToStep: (step: number) => void;
  setSpeed: (speed: Speed) => void;
}
export function useReplay(trace: Trace | null): Replay;   // BASE_MS = 900, divided by speed

// src/trace/stepText.ts
export interface StepDescription {
  i: number; name: string; role: string; inDialog: string | null;
  invisibleFocus: boolean; backwardsFocus: boolean; isBody: boolean; url: string | null;
  text: string;
}
export function describeStep(trace, step, backwards?: BackwardsStep[], previous?): StepDescription;
// text = `Step ${i}: ${key} → focus on '${name}' ${role}${dialog}${gap}${jump}`
//   gap = ' — no visible focus indicator', jump = ' — focus jumped backwards'
// body step: `Step ${i}: ${key} → focus is on the page itself (no control focused)[ — now on ${url}]`
export function stepAnnouncement(trace: Trace, cursor: number): string;
// `Step N of M: Key. Focus is on 'name', role[, in dialog 'x'].` [+ ' No visible focus indicator.']
// + `Finding (<label>): <explanation>` for each finding the step enters from outside its nodes

// src/trace/StepList.tsx
export function StepList(props: { trace: Trace; currentStep: number }): JSX.Element
// <ol id="trace-list" aria-labelledby="trace-heading">, <li id={`step-${i}`}>, aria-current="step"

// src/app/Findings.tsx
interface FindingsProps { trace: Trace | null; onJumpToStep: (step: number) => void }
// invisible-focus summary + "Jump to first", one <h3> per finding, "Jump to step N", backwards hint

// src/app/MazeSlot.tsx — the only importer of the maze
export interface MazeSlotProps { trace: Trace; step: number; reducedMotion: boolean }
// <figure data-testid="maze" data-reduced-motion> + <figcaption>

// src/maze/Maze.tsx
export interface MazeProps { trace: Trace; step: number; reducedMotion: boolean }  // step 0 = start node
export function Maze(props: MazeProps): JSX.Element

// src/trace/invisibleFocus.ts
export function invisibleFocusNodes(trace: Trace): InvisibleFocusControl[];  // one per control
export function hasInvisibleFocus(focus: FocusSnapshot | undefined): boolean;

// src/trace/judgeOutcome.ts / tourFacts.ts
export function recordedOutcome(trace: Trace | null): { canOrder: boolean; keys: number | null; kind: FindingKind | null };
export function tourFacts(trace: Trace | null): TourFacts | null;

// src/trace/specs.ts
export function getSpec(taskId: TaskId): { fileName: string; spec: string } | null;
export function downloadSpec(taskId: TaskId): boolean;

// src/possess/*
export function PossessPanel(props: { taskId?: TaskId }): ReactElement;
export function snapshotOf(element: Element): FocusStop;           // describe.ts
export function addStop(state: PathState, stop: FocusStop): PathState;   // pathReducer.ts
```

### Maze rendering (src/maze)

`layoutMaze(trace)` is pure and returns `MazeLayout`: rooms (grouped by URL plus open dialogs),
variants (one per macro), tiles in Tab-ring order (`ringOrder`: follow Tab edges from the lowest focus
index, then leftovers), connectors in the gaps between rooms, markers (one per kind and room, with a
count), and a summary sentence used as the `<svg>` `<title>`.

- **Scaled layout.** At most `MAX_VARIANTS_PER_ROOM = 2` variants are drawn per room; visited variants
  always are. The rest become a "N more Tab loops" badge whose folded nodes keep a `<title>`.
  "Show full graph" (default off, reset when the trace changes) reveals everything. Names wrap at 17
  characters and the row grows (up to 12 lines); the viewport scrolls and is focusable rather than
  shrinking the type.
- **Findings.** `trap` is a carved circle-slash rune "No keyboard exit" in a blood-red room;
  `intentional-loop` a warded ellipse plus an exit door whose label comes from `loopExitKeys` (the
  trace's edges, using the classifier's qualifying rule: Escape, or Enter/Space on a button or link);
  `blocked` a tombstone "Goal unreachable" with the goal in the predicate's words (`blockedText`);
  `completed` lanterns along the replay path plus a door; `focus-lost` a fog patch.
- **Wisp.** One `<g data-testid="wisp">` at the current tile, a trail of earlier presses, a three-press
  tail. The wisp's pulse, bloom and flicker (and the room fog drift) animate only inside
  `@media (prefers-reduced-motion: no-preference)` and, for the wisp, `data-animated="true"`.
- **Ghosts and backwards arrows.** A ghost glyph on tiles with `visibleFocus === false`; a left arrow on
  the source and destination tiles of a backwards jump. Both are `aria-hidden` and static.
- **Scrolling.** `revealWithin(viewport, target, behavior)` scrolls only the maze viewport by the
  overflow of the tile; `scrollIntoView` is deliberately not used because it also scrolls the document.

### Shell behaviour not in the original design

- **Autoplay.** On first load of Cursed Checkout with a bundled trace and no reduced-motion preference,
  `App` calls `replay.play()` once; focus never moves.
- **Show fix.** Parks focus on the task picker, announces "Showing the fixed trace for <label>.", and
  switches to the `-fixed` twin task (its trace replaces the cursed one). The export of a test is a
  separate "Export test" section.
- **No-recording escape.** With no trace the replay controls stay mounted but disabled and a "Back to
  <task>" button returns to a recorded task, because a select alone was a keyboard dead end.
- **Provenance.** `provenanceLine` states golden (CI, real Playwright) versus hand-written sample.

### Possess the wisp (src/possess)

`PossessPanel` embeds `${BASE_URL}fixtures/<path>` in an iframe when its `<details>` opens, reads the
iframe's same-origin `contentDocument`, and on `focusin` appends `snapshotOf(target)` (role, accessible
name, enclosing `dialog[open]` or `[role=dialog][aria-modal=true]`) to a `PathState`. `addStop` flags
"stuck in <dialog>" when the same stop repeats in the trailing run inside one dialog (`STUCK_REPEATS =
2`) and bounds the path at `PATH_LIMIT = 400`. The exit is two plain Escape presses counted in the
capture phase (autorepeat and modifier combinations ignored); the first press is left to the fixture,
the second is stopped and closes the panel. The panel is explicitly "not an audit": findings come only
from recorded traces.

### Integration rules the shell encodes

- `Findings` never renders a finding without its `explanation`; `findingStep` maps a finding to the first
  step visiting one of its nodes (step 1 when none does), and the jump link both scrolls
  (`href="#step-N"`) and cues the replay (`onJumpToStep`).
- `useGlobalReplayKeys` binds Space, ← and → on `window`, ignores events from any interactive element or
  ancestor (`closest(INTERACTIVE)`), modifier keys and IME composition.
- `useHighContrast` sets `data-theme="high-contrast" | "normal"` on `<html>`; the palette is CSS custom
  properties in `src/theme/base.css`.

## Data Models

The only data model is `Trace` and `Finding` from `packages/core/src/types.ts` (frozen), mirrored by
`packages/core/schema/trace.v1.json`. The app adds no persisted state and changes no contract:
`TASKS` maps a task id to a label, blurb and fixture path; `cursor`, `playing`, `speed`, `notice`,
`highContrast`, "Show full graph" and the possess path are React state only. `step` is 1-based and
`step.i` is 1-based in the trace; the list keys on `i`. Ghost and backwards-jump information is derived
from `FocusSnapshot.visibleFocus` and `rect`, not from a new `FindingKind`.

## Correctness Properties

The properties below are what the audit found asserted. Enumerated browser checks live in
`apps/web/tests/*.pw.ts`; generated-input properties exist only for the backwards-focus detector.

### Property 1: Every drawn element is described

For the bundled sample and golden traces, the maze
`<svg>` has `role="img"`, `aria-labelledby="maze-title"`, `aria-describedby="trace-list"`, and every
tile, room and finding marker has a `<title>`. _(`Maze.test.tsx`; generated traces in `Maze.property.test.tsx`,
fast-check, 200 runs, task 10.3, #126.)_

**Validates: Requirements 2.3, 2.4, 11.5**

### Property 2: The list is the trace

For the bundled traces and every cursor, the list has one item per
step, item text equals `describeStep(...).text`, and exactly one item carries `aria-current="step"`, the
cursor's. _(`App.test.tsx`, `StepList.test.tsx`; generated traces in `StepList.property.test.tsx`, fast-check,
200 runs, task 10.3, #126.)_

**Validates: Requirements 4.1, 4.2**

### Property 3: The live region says a finding once

`stepAnnouncement` includes a finding only on the
step that enters its nodes from outside; it stays quiet while the replay remains inside the span,
repeats on re-entry, and is empty past the end. _(`stepText.test.ts`.)_

**Validates: Requirements 5.1, 5.2, 5.3, 5.6**

### Property 4: Findings have prose and a resolvable target

Every finding renders an `<h3>`, its
`explanation`, and a "Jump to step N" link where `#step-N` exists: the first visiting step, or step 1
when no step visits its nodes. _(`Findings.test.tsx`, `keyboard.pw.ts`.)_

**Validates: Requirements 6.1, 6.2, 6.3**

### Property 5: One control, one ghost

`invisibleFocusNodes` returns one entry per control (URL plus
selector, or role and name), never the body, ordered by first step. _(`invisibleFocus.test.ts`.)_

**Validates: Requirements 13.1, 6.4**

### Property 6: Reduced motion changes rendering, not data

With `prefers-reduced-motion: reduce` no CSS
animation or transition runs during replay, autoplay is skipped, and the list and findings still update.
_(`reduced-motion.pw.ts`, `autoplay.test.tsx`.)_

**Validates: Requirements 3.3, 8.5, 17.4**

### Property 7: Keyboard-only completeness

Every control is reached in Tab order, operable with Enter or
Space, no element has a positive `tabIndex`, the skip link reaches main, Space/←/→ drive the replay from
the page, and Space on a focused button still activates that button. _(`keyboard.pw.ts`, `replay.pw.ts`,
`focus-visible.pw.ts`.)_

**Validates: Requirements 7.1, 7.2, 7.3, 8.2, 11.1**

### Property 8: axe is clean

Zero serious/critical violations (wcag2a, wcag2aa, wcag21a, wcag21aa) in the
default and high-contrast themes at the default Chromium viewport, also with the backwards hint rendered,
and at 360×640. _(`a11y.pw.ts`; 360×640 in "on a 360x640 phone" in `haunted-settings.pw.ts`, task 10.7,
#126.)_

**Validates: Requirements 8.3, 11.2**

### Property 9: The page passes its own audit

`scripts/dogfood.mjs` explores the built app with
`tasks/tabquest-ui.task.json` and reports zero `trap` and zero `blocked`. _(`.github/workflows/dogfood.yml`.)_

**Validates: Requirements 8.4**

### Property 10: Backwards-jump detection

Pure and deterministic; see `.kiro/specs/backwards-wisp/`.
_(`backwardsFocus.test.ts`, fast-check, 200 runs.)_

**Validates: Requirements 14.1, 11.6**

### Property 11: Verdicts come from findings

`recordedOutcome` and `tourFacts` derive keys and step
numbers from the trace and invent nothing when the trace has no conclusive finding. _(`judgeOutcome.test.ts`,
`tourFacts.test.ts`, `JudgeHeadline.test.tsx`, `JudgesTour.test.tsx`.)_

**Validates: Requirements 16.2, 17.2, 1.10**

## Error Handling

- A task with no bundled trace shows "Not recorded yet." and "No maze map yet for this task.", keeps the
  controls mounted and disabled, and offers "Back to <task>". An invalid trace has no UI error state
  today (task 2.3).
- `useReplay` clamps the cursor to `1..max(steps.length, 1)`, so an empty trace cannot produce step 0 or
  `NaN`; `play()` is a no-op with no steps.
- A missing `nodes[step.node]` falls back to the node ID in the text; a nameless control falls back to
  its tag; a step on the page body is described as "the page itself".
- `ExportTest` disables its button with an explanation when the trace or generated spec is missing.
- `PossessPanel` tolerates a cross-origin iframe (it reads nothing) and bounds the path.
- Two golden traces for one task keep the first and `console.warn` once at load. This is the only
  console output.

## Testing Strategy

1. **Vitest** (`pnpm --filter @tabquest/web test`, `vitest run --dir src`) colocated with the source:
   `layout`, `reveal`, `Maze`, `stepText`, `StepList`, `invisibleFocus`, `backwardsFocus` (fast-check,
   200 runs), the `*.property.test.ts(x)` files from `.kiro/specs/web-test-hardening/` (fast-check,
   200 runs, shared `RUNS` in `src/trace/traceArbitrary.ts`), `judgeOutcome`, `tourFacts`, `possess/describe`, `possess/pathReducer`, `App`,
   `autoplay`, `Findings`, `JudgeHeadline`, `JudgesTour`.
2. **Playwright** (Chromium only, `*.pw.ts`, `reducedMotion: 'reduce'` by default, `workers: 1`,
   `retries: 0`) over the built page via `vite preview`: keyboard, replay, task picker, show fix, export
   status, reduced motion, focus-visible, ghosts, possess, judges tour, judge first ten seconds,
   maze legibility at a mobile viewport, and axe in both themes.
3. **Dogfood in CI:** build, then `scripts/dogfood.mjs` explores the built UI; zero trap and blocked.
4. **Scripts:** `apps/web/scripts/gen-specs.mjs` (prebuild), `smoke-backwards.mjs` (prints counts, not an
   assertion), `qa-live.mjs` (manual judge-experience QA against the deployed URL).
5. **No fixed sleeps:** `judge-first-10s.pw.ts` waits on state, not on `page.waitForTimeout` (task 10.5,
   b88f1d1, #132).

## Drift found (Kiro audit, 2026-12-02)

Audit of this spec against `apps/web/**` on branch `kiro/spec-sync` (issue #114). Code is the source of
truth; no code was changed.

1. **Status banner.** Removed "branch, not yet merged", "`src/maze/**` is empty", the placeholder
   `MazeSlot` and "Tasks 4–8 are not merged". All of it is on the audited branch. Tasks marked done with
   file paths.
2. **Maze scope.** The spec said "one room per macro state, one corridor per ring". The code groups macros
   by URL plus open dialogs into one room with variant rings, folds extras behind a badge and hides
   unvisited rooms behind "Show full graph". Rewrote Requirement 2 and added Requirement 12.
3. **Warded loop door.** The spec said an "Esc door". The code names the exit key from the trace's edges
   (`loopExitKeys`) and never assumes Escape, consistent with the canonical trap definition
   (GOAL.md 2026-12-02: qualifying exit = Escape, or Enter/Space on a button or link). Rewrote 2.2, 2.7.
4. **Trap wording and blocked text.** Added the actual labels ("No keyboard exit", "Goal unreachable",
   "Focus lost: no visible focus indicator") and the rule that a trap is reported separately from a
   blocked goal, never as its cause (`blockedText`).
5. **Maze props.** `step` may be 0 (start node); `MazeSlot` adds a `<figure>` caption. Updated 3.1, 3.2.
6. **Reduced motion.** The spec said "static highlight instead of a travelling wisp". The code keeps one
   wisp group that is not animated (`data-animated="false"`); CSS animation is gated by the media query.
   Updated 3.3.
7. **Step sentence.** Added the three variants the code has: no visible focus indicator (ghost), focus
   jumped backwards, and the page-body wording with the optional URL change. Updated 4.1 to 4.6 and
   `StepDescription`.
8. **Live-region wording.** The spec said the announcement is the step sentence. The code announces a
   different sentence ("Step N of M: Key. Focus is on …") and an action notice. Updated Requirement 5.
9. **Step-list behaviours not present.** Removed "list marks every step that visits a finding" (4.4) and
   "list scrolls the current step into view" (4.5). Neither is implemented (task 5.3 stays open).
10. **Findings panel.** Added the invisible-focus summary with "Jump to first" and the "Focus order hints"
    section (Requirement 6.4, 6.5).
11. **Controls.** `Show fix` switches to the fixed trace; it does not reveal "the exported test". "Try it
    yourself" uses `rel="noopener noreferrer"`, not `noreferrer`. High contrast sits in the header, not the
    controls row. Added `play`, the 900 ms base interval and replay-from-start. Updated Requirement 7.
12. **Footer.** The spec said a "Kiro write-up" link; the code links "Kiro log" (`docs/KIRO_LOG.md`).
13. **Axe viewports.** The spec said axe at 1280×720 and 360×640. `a11y.pw.ts` runs at the default viewport
    only; 360×640 is used by `maze-legibility.pw.ts` for layout. Reworded 8.3; task 10.7 open.
    _Resolved after the audit:_ `haunted-settings.pw.ts` runs axe at 360×640 in both themes (12acb92, #126).
14. **Dogfood task.** The spec named "reach Export test and activate it". The file is
    `tasks/tabquest-ui.task.json` with goal text "Download requested: cursed-checkout.spec.ts", the status
    line written by the Export button. Updated 8.4 and Requirement 18.
15. **Invalid-trace error state.** The spec promised "a readable error state" for an invalid trace. Only the
    missing-trace state exists. Reworded 9.4; task 2.3 open.
16. **Truncation notice.** Requirement 10.4 is not implemented: no component reads `stats.truncated`.
    Kept as a requirement; task 7.3 open.
    _Resolved after the audit:_ `Findings.tsx` renders `truncated-note` when `stats.truncated` is true,
    covered by `Findings.property.test.tsx` (12acb92, #126).
17. **Properties 1 to 6 (generated traces).** The spec promised fast-check rendering properties at 200 runs.
    Only `backwardsFocus.test.ts` uses fast-check. Rewrote the properties to what is asserted and kept
    the generated-trace version as task 10.3.
    _Resolved after the audit:_ the web-test-hardening spec added fast-check properties at 200 runs,
    including `StepList.property.test.tsx` and `Maze.property.test.tsx` (12acb92, #126).
18. **Sleeps in tests.** Requirement 11.7 and tech steering forbid fixed sleeps; `judge-first-10s.pw.ts`
    uses `waitForTimeout` twice. Recorded as task 10.5.
    _Resolved after the audit:_ replaced by state-based waits (b88f1d1, #132).
19. **New requirements for shipped work:** maze scaled layout (12), ghosts (13), backwards hint (14,
    referencing `backwards-wisp`), possess the wisp (15), judges' tour (16), judge headline and autoplay
    (17), export test (18), how it works (19).
20. **Guardrail 4 check.** Verified: bundled traces only, provenance line separates CI recordings from
    the hand-written sample, the possess panel dispatches no key events. No contradiction found.
21. **Guardrail 1 check.** Banner text "Bounded keyboard audit — not a WCAG certification" is in
    `App.tsx` and `index.html`; no test asserts the banner (task 20.1).
22. **Trap definition check.** The web app never classifies; it draws `trace.findings`. Its only
    classification-adjacent code, `loopExitKeys`, mirrors the qualifying-exit rule. No contradiction.

## Open questions

1. **Autoplay vs steering.** `.kiro/steering/a11y-ui.md` says "Never autoplaying a replay on load". The app
   autoplays the cursed recording once unless reduced motion is requested, and tests assert it
   (`autoplay.test.tsx`, `judge-first-10s.pw.ts`). Which wins? This spec records the shipped behaviour
   (17.4) and leaves the steering file untouched.
2. **"0 serious/critical" in the Judge_Headline.** The string is fixed in `JudgeHeadline.tsx`, not read
   from a trace or an axe run, which sits uneasily with "every number in the UI comes from the trace".
   `apps/fixtures/tests/axe.e2e.ts` gates it for the fixtures, but I could not confirm that anything
   feeds the UI from that result.
3. **"Explicit budgets are printed with each trace"** (`HowItWorks.tsx`). The trace summary prints
   steps, focus positions and findings only. I found no UI that prints bounds. Is the claim wrong, or is a
   budgets line planned?
4. **Invalid traces.** Is a schema check at load time wanted (task 2.3), or is `pnpm check:schema` in CI
   deemed enough?
5. Resolved by #126: the notice (Requirement 10.4) is built in `Findings.tsx` (`truncated-note`). The
   bundled goldens are not truncated, so only the unit test shows it.
6. **Contrast evidence.** Requirement 8.1 is covered only through axe's text-contrast rule. I did not
   compute the token ratios in `src/theme/base.css` or `Maze.module.css`. Answered by G-82 (#186, spec `ui-contrast`):
   the drawn token pairs are tested in `apps/web/src/theme/tokens.test.ts` and the focus rings and control edges in
   `apps/web/tests/contrast.pw.ts`, both themes. The one stale figure (high-contrast amber, 6.4:1 stated, 6.56:1
   computed) was corrected.
7. **`scripts/dogfood.mjs` and `.github/workflows/deploy.yml`.** I confirmed they exist and the workflow
   invokes the script; I did not read the script or the deploy workflow, so 8.4 and 9.3 rest on their
   names and the `qa-live.mjs` header.
8. **Unit-test coverage of a few modules.** Names of tests in `layout.test.ts`, `StepList.test.tsx` and
   `describe.test.ts` were read from a partial search; coverage lines in Requirements 4, 12 and 15 cite
   the files, not individual cases.
9. **Test tooling.** The shell was unavailable during this audit, so no test was run. "Covered by"
   means a test exists that asserts the behaviour, not that it passed today.
