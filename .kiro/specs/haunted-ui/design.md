# Design Document

## Overview

The web app is a single static React 19 page that renders a bundled `Trace`. There is no backend and
no live exploration: `src/trace/loadTraces.ts` globs `traces/{golden,sample}/*.trace.json` at build
time (`import.meta.glob`, eager), so the deployed page carries its evidence with it (AT7).

Three ideas keep the UI honest:

1. **One replay clock.** `useReplay` owns `cursor` (1-based index into `trace.steps`), `playing` and
   `speed`. The maze, the list, the live region and the findings all read the same cursor, so nothing
   can disagree about which step is on screen.
2. **One sentence builder.** `describeStep` in `src/trace/stepText.ts` is the only place the step
   text is produced; the list, the live region and the tests call it.
3. **One maze seam.** `MazeSlot` is the only module that imports `src/maze/Maze`, behind exactly
   `{ trace, step, reducedMotion }`, which is how wp7-maze (G-22) lands without touching the shell.

Current state on `wp/wp6-ui-shell` (G-12, branch, not yet merged): `App`, `MazeSlot` (placeholder),
`Findings`, `HowItWorks`, `StepList`, `ReplayControls`, `useReplay`, `useGlobalReplayKeys`,
`useHighContrast`, `usePrefersReducedMotion`, `stepText`, `findings`, `loadTraces`. `src/maze/**` is
empty until G-22.

## Architecture

```mermaid
flowchart TD
  HTML["index.html"] --> MAIN["main.tsx"]
  MAIN --> APP["App.tsx"]
  LT["trace/loadTraces.ts (import.meta.glob)"] --> APP

  APP --> PICK["task picker (TASKS)"]
  APP --> HOOK["controls/useReplay(trace)"]
  APP --> MAZE["app/MazeSlot {trace, step, reducedMotion}"]
  MAZE --> MAZEI["maze/Maze (wp7-maze)"]

  HOOK --> LIST["trace/StepList {trace, currentStep}"]
  HOOK --> CTRL["controls/ReplayControls (Replay)"]
  HOOK --> LIVE["aria-live=polite region"]
  APP --> FIND["app/Findings {trace, onJumpToStep}"]

  STEP["trace/stepText.describeStep"] --> LIST
  STEP --> LIVE
  FIND --> STEP
  RM["trace/usePrefersReducedMotion"] --> APP
  HC["controls/useHighContrast"] --> APP
  KEYS["controls/useGlobalReplayKeys"] --> HOOK

  LIST -. "id=trace-list" .-> MAZE
  FIND -. "href=#step-N" .-> LIST
```

Data flows one way: trace → cursor → {maze, list, live region}. Every control mutates the cursor
through `useReplay` and pauses playback, so a hand-stepped demo cannot be overtaken by the clock.

## Components and Interfaces

Signatures as they exist on `origin/wp/wp6-ui-shell` (G-12); the maze props are the contract G-22
implements.

```ts
// src/controls/useReplay.ts
export type Speed = 0.5 | 1 | 2;
export interface Replay {
  cursor: number;              // 1-based index into trace.steps
  playing: boolean;
  speed: Speed;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  goToStep: (step: number) => void;
  setSpeed: (speed: Speed) => void;
}
export function useReplay(trace: Trace | null): Replay;

// src/trace/stepText.ts — the single sentence builder
export interface StepDescription { i: number; name: string; role: string; inDialog: string | null; text: string }
export function describeStep(trace: Trace, step: Trace['steps'][number]): StepDescription;
// text = `Step ${i}: ${key} → focus on '${name}' ${role}${inDialog ? ` in dialog '${inDialog}'` : ''}`

// src/trace/StepList.tsx
export function StepList(props: { trace: Trace; currentStep: number }): JSX.Element
// <ol id="trace-list" aria-labelledby="trace-heading">, one <li id={`step-${step.i}`}>,
// aria-current="step" on the current one only

// src/app/Findings.tsx
interface FindingsProps { trace: Trace | null; onJumpToStep: (step: number) => void }
// one <h3> per finding, trace.explanation as prose, <a class="jump-link" href={`#step-${n}`}>

// src/app/MazeSlot.tsx — the only importer of the maze
export interface MazeSlotProps { trace: Trace; step: number; reducedMotion: boolean }

// src/maze/Maze.tsx (wp7-maze, G-22)
export interface MazeProps { trace: Trace; step: number; reducedMotion: boolean }
export function Maze(props: MazeProps): JSX.Element
// <svg role="img" aria-labelledby="maze-title" aria-describedby="trace-list">, <title> per node,
// data-reduced-motion on the <svg> (or its figure) so CSS can switch the wisp to a static marker
```

Integration rules the shell already encodes and G-22 must keep:

- `Findings` never renders a finding without its `explanation`; `findingStep` maps a finding to the
  first step that visits one of its nodes, and the jump link both scrolls (`href="#step-N"`) and cues
  the replay (`onJumpToStep`).
- `useGlobalReplayKeys` binds Space / ←/→ on the document, ignores keystrokes from form fields and
  modified keystrokes, and never intercepts Space on a focused button.
- `useHighContrast` toggles one class on the root; the palette lives in `src/theme/base.css` as
  tokens, never as raw hex in a component.

## Data Models

The only data model is `Trace` and `Finding` from `packages/core/src/types.ts`, mirrored by
`packages/core/schema/trace.v1.json`. The app adds no persisted state: `loadTraces.ts` bundles
traces, `TASKS` (`cursed-checkout`, `cursed-checkout-fixed`, `haunted-settings`) maps a task to its
fixture path under `${BASE_URL}fixtures/`, and `cursor`/`playing`/`speed`/`highContrast` are React
state only. `step` is always 1-based; `step.i` is 1-based in the trace, and the list keys on `i`.

## Correctness Properties

Generated traces (random node/edge/step/finding counts, including 0 steps, 1 macro, truncated runs)
drive Properties 1–6 in Vitest + fast-check (≥ 200 runs); 7–9 are enumerated checks in Playwright.

**Property 1 — Every node is described.** For all traces, rendering the maze produces a `<title>` for
every node that appears in `trace.nodes`, the `<svg>` has `role="img"`, and its `aria-describedby`
names an element that exists (`trace-list`).

**Property 2 — The list is the trace.** For all traces and all cursors `1..steps.length`: the list has
exactly `steps.length` items, item `k` contains `describeStep(trace, steps[k-1]).text`, exactly one
item carries `aria-current="step"` and it is the cursor's, and no item renders `undefined`.

**Property 3 — The live region says it once.** For all traces and cursor sequences, the announced text
changes only when the step changes, each announcement contains the current step sentence, and a
finding is announced exactly once — on the first step that enters one of its nodes.

**Property 4 — Findings always have prose and a resolvable target.** For all traces, every finding
renders an `<h3>` and a non-empty paragraph equal to `finding.explanation`, and its jump link targets
an existing `#step-N`: the first step that visits one of the finding's nodes, or step 1 when none does
(a `blocked` finding points at the initial focus position, which no press lands on — the committed
sample trace has exactly this case). The link never points at a missing anchor, and a trace with zero
steps renders no jump links at all.

**Property 5 — Degenerate traces render.** For all traces with 0 steps, 1 node, no findings or
`truncated: true`, the app renders without throwing, keeps the banner, and states the truncation next
to the findings.

**Property 6 — Reduced motion is a rendering change, not a data change.** For all traces, with
`reducedMotion` true: the trace list and the findings are identical to the animated case (same items,
same text, same `aria-current`), and no transition/animation is declared on the wisp.

**Property 7 — Keyboard-only completeness (AT6).** Enumerated over the built page: every control is
reached in Tab order without a mouse, every one activates with Enter or Space, no element has a
positive `tabIndex`, the skip link reaches the main content, and Space/←/→ drive the replay from the document
body while Space on a focused button still activates that button.

**Property 8 — axe is clean.** Enumerated: axe-core reports zero serious/critical violations in the
default and high-contrast themes, at 1280×720 and 360×640.

**Property 9 — The page passes its own audit.** The built app explored with the dogfood task ("reach
Export test and activate it") yields zero `trap` and zero `blocked` findings (G-31).

## Error Handling

- A trace that fails to load or validate is not rendered silently: the picker shows "Not recorded
  yet" for a task with no bundled trace, and an invalid trace shows a readable error state, never a
  blank page.
- `useReplay` clamps the cursor to `1..max(steps.length, 1)`, so an empty trace cannot produce step
  0 or `NaN`; every control is disabled when there is no trace.
- A missing `nodes[step.node]` falls back to the node ID in the text (Requirement 4.3) instead of
  printing `undefined`.
- No `console` noise in production builds, no unhandled promise rejections from `import.meta.glob`.

## Testing Strategy

1. **Vitest + Testing Library** (jsdom) for the shell: `StepList`, `Findings`, `describeStep`,
   `useReplay`, `MazeSlot` placeholder — Assertions from Properties 1–6, fast-check generated traces
   at ≥ 200 runs.
2. **Playwright** (Chromium) for the real page (AT6): a keyboard-only script over every control,
   `@axe-core/playwright` in both themes, reduced-motion emulation via
   `contextOptions.reducedMotion: 'reduce'`, and the live-region text asserted after each step.
3. **Screenshots** of maze states only as a smoke check of the golden traces, never as the assertion
   (text assertions are the contract).
4. **Dogfood in CI** (G-31): build, preview, `tabquest explore` the dogfood task against the preview,
   fail on any `trap`/`blocked` finding.
