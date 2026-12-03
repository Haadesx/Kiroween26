# Implementation Plan

`(G-12)` shell/trace/controls (`wp6-ui-shell`), `(G-22)` maze (`wp7-maze`), `(G-30)` costume pass
(`wp10-polish`), `(G-31)` dogfood (`wp11-dogfood`), `(G-33)` export and judge-experience work,
`(G-35)` ghosts. Audited against the code on 2026-12-02 (issue #114): `[x]` = shipped on the audited
branch with the file named, and where one exists the test that covers it. `[ ]` = genuinely not
implemented or not asserted yet. Requirements 12 to 19 and tasks 12 to 19 record shipped work the
original plan did not have. Re-checked against `dev` on 2026-12-03 (G-73): tasks 7.3, 10.3, 10.5 and
10.7 were closed by later PRs and now name the commit and PR that closed them.

## Overview

Audit of the `haunted-ui` plan against `apps/web` as shipped. Open items are listed in the graph
below; every other task is done.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["2.3", "5.3", "20.1"] }
  ]
}
```

## Notes

- Open tasks are independent of each other, so they share one wave.
- `.kiro/steering/a11y-ui.md` says never autoplay on load; the shipped app autoplays the cursed
  recording unless reduced motion is requested (task 4.4). See the open questions in `design.md`.

## Tasks

- [x] 1. Contracts and inputs (G-04)
  - [x] 1.1 Read `packages/core/src/types.ts` and the bundled traces; treat the trace as the only input (no backend) _(G-04)_
    _Requirements: 1.5, 9.1_
  - [x] 1.2 Confirm the bundled-trace glob and the three task ids (`cursed-checkout`, `cursed-checkout-fixed`, `haunted-settings`) plus the fixture paths under `/fixtures/`: `apps/web/src/trace/loadTraces.ts` _(G-04)_
    _Requirements: 1.2, 9.1, 9.3_

- [x] 2. Static delivery (G-12, G-13)
  - [x] 2.1 Vite build with the configured base path; fixtures under `/fixtures/`; traces bundled from `traces/{golden,sample}` (golden wins): `apps/web/vite.config.ts`, `apps/web/src/trace/loadTraces.ts`, `.github/workflows/deploy.yml` _(G-12)_
    _Requirements: 9.1, 9.3_
  - [x] 2.2 "Not recorded yet." and "No maze map yet for this task." for a task with no bundled trace, controls disabled but mounted: `apps/web/src/app/App.tsx`; covered by `apps/web/src/app/App.test.tsx` _(G-12)_
    _Requirements: 1.7, 9.4_
  - [ ] 2.3 Readable error state for a bundled trace that is present but invalid (nothing validates it in the UI today)
    _Requirements: 9.4_
  - [x] 2.4 Prebuild generation of the downloadable specs: `apps/web/package.json` (`prebuild`), `apps/web/scripts/gen-specs.mjs` _(G-33)_
    _Requirements: 9.6_

- [x] 3. Theme tokens (G-12, then G-30)
  - [x] 3.1 `apps/web/src/theme/base.css` holds the palette as CSS custom properties; `data-theme` on `<html>` switches default and high contrast _(G-12)_
    _Requirements: 8.1_
  - [x] 3.2 Assert contrast: text ≥ 4.5:1, large text and UI boundaries ≥ 3:1, in both themes. Text: axe's text-contrast rule (`apps/web/tests/a11y.pw.ts`) and the drawn token pairs in `apps/web/src/theme/tokens.test.ts`; UI boundaries: every focus ring and control edge Tab reaches, measured against what is behind it by `apps/web/tests/contrast.pw.ts`, both themes (spec `ui-contrast`) _(G-12, G-82)_
    _Requirements: 8.1_
  - [x] 3.3 `useHighContrast` sets `data-theme`, state exposed with `aria-pressed`, toggle stays reachable with no trace: `apps/web/src/controls/useHighContrast.ts`, `apps/web/src/app/App.tsx`; covered by `apps/web/src/app/App.test.tsx`, `apps/web/tests/keyboard.pw.ts` _(G-12)_
    _Requirements: 7.9, 8.6_

- [x] 4. Replay clock (G-12)
  - [x] 4.1 `useReplay(trace)` returning `{ cursor, playing, speed, toggle, play, next, prev, goToStep, setSpeed }`, cursor clamped to `1..max(steps.length, 1)`, one timeout per step: `apps/web/src/controls/useReplay.ts` _(G-12)_
    _Requirements: 7.4, 7.5, 7.6, 7.10, 7.11_
  - [x] 4.2 Every manual cue (arrow, button, jump link) pauses playback: `apps/web/src/controls/useReplay.ts`; covered by `apps/web/src/app/App.test.tsx`, `apps/web/tests/replay.pw.ts` _(G-12)_
    _Requirements: 7.4_
  - [x] 4.3 `useGlobalReplayKeys`: Space and ←/→ on the window; ignore interactive targets, modifier keys and IME composition: `apps/web/src/controls/useGlobalReplayKeys.ts`; covered by `apps/web/src/app/App.test.tsx` _(G-12)_
    _Requirements: 7.3_
  - [x] 4.4 Load-time autoplay of the cursed recording, skipped under reduced motion, never moving focus: `apps/web/src/app/App.tsx`; covered by `apps/web/src/app/autoplay.test.tsx`, `apps/web/tests/judge-first-10s.pw.ts` _(G-33)_
    _Requirements: 8.5, 17.4_

- [ ] 5. Trace list and sentence builder (G-12)
  - [x] 5.1 `describeStep(trace, step, backwards?, previous?)` as the only place the step sentence is built, with fallbacks for a missing node, a nameless control, the page body, no visible focus indicator and a backwards jump: `apps/web/src/trace/stepText.ts`; covered by `apps/web/src/trace/stepText.test.ts` _(G-12)_
    _Requirements: 4.1, 4.3, 4.4, 4.5, 4.6_
  - [x] 5.2 `StepList({ trace, currentStep })`: `<ol id="trace-list" aria-labelledby="trace-heading">`, one `<li id="step-N">`, `aria-current="step"` on exactly the cursor's: `apps/web/src/trace/StepList.tsx`; covered by `apps/web/src/app/App.test.tsx`, `apps/web/src/trace/StepList.test.tsx` _(G-12)_
    _Requirements: 4.1, 4.2_
  - [ ] 5.3 Scroll the current step into view without stealing focus; `StepList` does not scroll today (only the maze viewport does) _(G-12)_
    _Requirements: 4.7_

- [x] 6. Live region (G-12)
  - [x] 6.1 One visually hidden `role="status"` polite region announcing `stepAnnouncement(trace, cursor)` or the action notice: `apps/web/src/app/App.tsx`, `apps/web/src/trace/stepText.ts`; covered by `apps/web/src/trace/stepText.test.ts`, `apps/web/tests/replay.pw.ts` _(G-12)_
    _Requirements: 5.1, 5.3, 5.4, 5.5, 5.6_
  - [x] 6.2 Announce a finding only on the step that enters it from outside its nodes, with `finding.explanation` verbatim: `apps/web/src/trace/stepText.ts`; covered by `apps/web/src/trace/stepText.test.ts` _(G-12)_
    _Requirements: 5.2_

- [x] 7. Findings panel (G-12)
  - [x] 7.1 `<h3>` per finding with `findingHeading`, the explanation as prose, and a "Jump to step N" link to `#step-N` that cues the replay (step 1 when no step visits the finding): `apps/web/src/app/Findings.tsx`, `apps/web/src/trace/findings.ts`; covered by `apps/web/tests/keyboard.pw.ts` _(G-12)_
    _Requirements: 6.1, 6.2_
  - [x] 7.2 Empty state as a sentence ("No findings recorded for this task."): `apps/web/src/app/Findings.tsx` _(G-12)_
    _Requirements: 6.3_
  - [x] 7.3 State next to the findings that the run hit its bounds when `stats.truncated` is true: `apps/web/src/app/Findings.tsx` (`truncated-note`); covered by `apps/web/src/app/Findings.property.test.tsx` _(G-53, 12acb92, #126)_
    _Requirements: 10.4_

- [ ] 8. Controls and layout (G-12)
  - [x] 8.1 Header with name, tagline and the permanent "Bounded keyboard audit — not a WCAG certification" banner: `apps/web/src/app/App.tsx` _(G-12)_
    _Requirements: 1.1, 10.1_
  - [x] 8.2 Task picker, maze and trace panes, findings, Possess panel, Export test, How it works, footer links (repository, Kiro log, fixtures): `apps/web/src/app/App.tsx`; covered by `apps/web/tests/task-picker.pw.ts` _(G-12)_
    _Requirements: 1.2, 1.3, 1.4_
  - [x] 8.3 Summon/Pause, Step back/forward, speed select (0.5×/1×/2×), Show fix, Try it yourself as native controls; High contrast in the header: `apps/web/src/controls/ReplayControls.tsx` _(G-12)_
    _Requirements: 7.1, 7.2, 7.5_
  - [x] 8.4 "Try it yourself" opens the fixture with `rel="noopener noreferrer"`; "Show fix" parks focus on the picker and selects the fixed twin's trace: `apps/web/src/controls/ReplayControls.tsx`, `apps/web/src/app/App.tsx`; covered by `apps/web/tests/keyboard.pw.ts`, `apps/web/tests/show-fix.pw.ts` _(G-12)_
    _Requirements: 7.7, 7.8_
  - [x] 8.5 Skip link to `#main`, logical tab order, no positive `tabIndex`: `apps/web/src/app/App.tsx`; covered by `apps/web/tests/keyboard.pw.ts` _(G-12)_
    _Requirements: 1.6, 8.2_
  - [x] 8.6 "Back to <task>" button when a task has no recording, focus parked on the picker first: `apps/web/src/app/App.tsx`; covered by `apps/web/src/app/App.test.tsx`, `apps/web/tests/show-fix.pw.ts` _(G-31)_
    _Requirements: 1.7, 1.8_
  - [x] 8.7 Provenance line and trace summary under the maze and trace list: `apps/web/src/trace/provenance.ts`, `apps/web/src/app/App.tsx` _(G-33)_
    _Requirements: 1.9, 1.10_

- [x] 9. The SVG maze (G-22)
  - [x] 9.1 `Maze({ trace, step, reducedMotion })`: rooms, corridors, tiles, the wisp at the cursor node with a trail and a three-press tail: `apps/web/src/maze/Maze.tsx`; covered by `apps/web/src/maze/Maze.test.tsx` _(G-22)_
    _Requirements: 2.1, 2.5, 3.1_
  - [x] 9.2 `<svg role="img" aria-labelledby="maze-title" aria-describedby="trace-list">` with a `<title>` on every room, tile, folded node, connector and marker; `MazeSlot` figure with caption: `apps/web/src/maze/Maze.tsx`, `apps/web/src/app/MazeSlot.tsx`; covered by `apps/web/src/maze/Maze.test.tsx` _(G-22)_
    _Requirements: 2.3, 3.2_
  - [x] 9.3 Finding language: trap sigil "No keyboard exit", warded loop with an exit door named from the graph's edges, tombstone "Goal unreachable", lantern path to a door, fog patch, each with a text label: `apps/web/src/maze/Maze.tsx`, `apps/web/src/maze/layout.ts`; covered by `apps/web/src/maze/Maze.test.tsx`, `apps/web/src/maze/layout.test.ts` _(G-22)_
    _Requirements: 2.2, 2.4, 2.6, 2.7, 2.8_
  - [x] 9.4 Reduced motion: `data-animated="false"` on the wisp, animations only under `prefers-reduced-motion: no-preference`: `apps/web/src/maze/Maze.module.css`; covered by `apps/web/tests/reduced-motion.pw.ts` _(G-22)_
    _Requirements: 3.3, 8.5_
  - [x] 9.5 Degenerate traces (one macro, no findings, one step) still produce a valid `<svg>`: `apps/web/src/maze/Maze.tsx`; covered by `apps/web/src/app/App.test.tsx` (the sample trace) _(G-22)_
    _Requirements: 3.4_

- [x] 10. Accessibility and dogfood evidence (G-12, G-31)
  - [x] 10.1 Playwright keyboard-only scripts over every control asserting focus, step changes and live-region text: `apps/web/tests/keyboard.pw.ts`, `apps/web/tests/replay.pw.ts`, `apps/web/tests/focus-visible.pw.ts` _(G-12)_
    _Requirements: 11.1, 7.2_
  - [x] 10.2 `@axe-core/playwright` (wcag2a/aa, 2.1 a/aa) in both themes at the default desktop viewport, serious/critical = 0, also with the backwards hint present: `apps/web/tests/a11y.pw.ts` _(G-12)_
    _Requirements: 8.3, 11.2_
  - [x] 10.3 Generated-trace rendering properties (every node has a `<title>`, list length equals `steps.length`, one `aria-current`) with fast-check at 200 runs: `apps/web/src/maze/Maze.property.test.tsx` (Property 11), `apps/web/src/trace/StepList.property.test.tsx` (Property 3), `apps/web/src/app/Findings.property.test.tsx`, shared `RUNS` in `apps/web/src/trace/traceArbitrary.ts` _(G-53, 12acb92, #126)_
    _Requirements: 11.5, 11.6_
  - [x] 10.4 Dogfood task `tasks/tabquest-ui.task.json` explored against the built page by `scripts/dogfood.mjs`: zero `trap`, zero `blocked`: `.github/workflows/dogfood.yml` _(G-31)_
    _Requirements: 8.4_
  - [x] 10.5 Replace `page.waitForTimeout(2200)` and `(1500)` in `apps/web/tests/judge-first-10s.pw.ts` with state-based waits; no `waitForTimeout` is left in `apps/web/tests` _(G-57, b88f1d1, #132)_
    _Requirements: 11.7_
  - [x] 10.6 Playwright config pins Chromium and `reducedMotion: 'reduce'` as the default: `apps/web/playwright.config.ts` _(G-12)_
    _Requirements: 11.4_
  - [x] 10.7 Run the same axe check at 360×640, both themes: "on a 360x640 phone" in `apps/web/tests/haunted-settings.pw.ts` _(G-53, 12acb92, #126)_
    _Requirements: 8.3_

- [x] 11. Costume pass (G-30)
  - [x] 11.1 Panelled rooms, sconces, cobwebs, blood drips, runes, tombstones, lanterns and fog drawn with SVG and CSS only: `apps/web/src/maze/Maze.tsx`, `apps/web/src/maze/Maze.module.css` _(G-30)_
    _Requirements: 2.2_
  - [x] 11.2 Keep every text and contrast guarantee after the polish; high contrast drops textures, glows and animation: `apps/web/src/maze/Maze.module.css`; covered by `apps/web/tests/a11y.pw.ts` _(G-30)_
    _Requirements: 8.1, 8.3_

- [x] 12. Maze scaled layout (G-30, G-47)
  - [x] 12.1 Pure deterministic `layoutMaze`, BFS room order, variant grouping by URL and dialog, wrapped tile labels, connectors: `apps/web/src/maze/layout.ts`; covered by `apps/web/src/maze/layout.test.ts`
    _Requirements: 12.1, 12.2, 12.6, 12.9, 12.10_
  - [x] 12.2 Fold variants beyond two per room into a badge that keeps a `<title>` per folded node: `apps/web/src/maze/layout.ts`, `apps/web/src/maze/Maze.tsx`
    _Requirements: 12.3_
  - [x] 12.3 "Show full graph" disclosure button, default collapsed, reset on trace change: `apps/web/src/maze/Maze.tsx`; covered by `apps/web/tests/maze-legibility.pw.ts`
    _Requirements: 12.4, 12.5_
  - [x] 12.4 Scroll only the maze viewport to the wisp's tile: `apps/web/src/maze/reveal.ts`, `apps/web/src/maze/Maze.tsx`; covered by `apps/web/src/maze/reveal.test.ts`, `apps/web/src/maze/Maze.test.tsx`, `apps/web/tests/maze-legibility.pw.ts`
    _Requirements: 12.7, 12.8, 8.7_

- [x] 13. Ghosts (G-35)
  - [x] 13.1 `invisibleFocusNodes(trace)` counts one control once, scoped to URL and selector: `apps/web/src/trace/invisibleFocus.ts`; covered by `apps/web/src/trace/invisibleFocus.test.ts`
    _Requirements: 13.1_
  - [x] 13.2 Ghost tiles in the maze, ghost glyph and clause in the step list, summary and "Jump to first" in the findings: `apps/web/src/maze/Maze.tsx`, `apps/web/src/trace/StepList.tsx`, `apps/web/src/app/Findings.tsx`; covered by `apps/web/src/trace/StepList.test.tsx`, `apps/web/src/app/Findings.test.tsx`, `apps/web/tests/ghosts.pw.ts`
    _Requirements: 13.2, 13.3, 4.4, 6.4_

- [x] 14. Backwards focus hint (spec `backwards-wisp`)
  - [x] 14.1 Surface `backwardsFocusSteps` in the step sentence, the findings hint and the maze arrow: `apps/web/src/trace/stepText.ts`, `apps/web/src/app/Findings.tsx`, `apps/web/src/maze/Maze.tsx`; covered by `apps/web/src/trace/backwardsFocus.test.ts`, `apps/web/src/app/Findings.test.tsx`, `apps/web/tests/a11y.pw.ts`, `apps/web/tests/reduced-motion.pw.ts`
    _Requirements: 14.1, 14.2, 14.3, 4.5, 6.5_

- [x] 15. Possess the wisp
  - [x] 15.1 Pure focus-stop description and path reducer with stuck detection and a 400-stop bound: `apps/web/src/possess/describe.ts`, `apps/web/src/possess/pathReducer.ts`; covered by `apps/web/src/possess/describe.test.ts`, `apps/web/src/possess/pathReducer.test.ts`
    _Requirements: 15.2, 15.4, 15.5_
  - [x] 15.2 Panel with same-origin iframe, `focusin` listener, two-Escape exit, "Leave the fixture" button, per-task fixture and Escape note, mini corridor: `apps/web/src/possess/PossessPanel.tsx`; covered by `apps/web/tests/possess.pw.ts`, `apps/web/tests/possess-audit.pw.ts`
    _Requirements: 15.1, 15.3, 15.6, 15.7, 15.8, 15.9, 15.10_

- [x] 16. Judges' tour
  - [x] 16.1 `tourFacts(trace)` derives the entry step and the first swallowed Escape: `apps/web/src/trace/tourFacts.ts`; covered by `apps/web/src/trace/tourFacts.test.ts`
    _Requirements: 16.2, 16.3_
  - [x] 16.2 `JudgesTour` open `<details>` with four steps and two links: `apps/web/src/app/JudgesTour.tsx`; covered by `apps/web/src/app/JudgesTour.test.tsx`, `apps/web/tests/judges-tour.pw.ts`
    _Requirements: 16.1, 16.4_

- [x] 17. Judge headline
  - [x] 17.1 `recordedOutcome(trace)` verdict and key count from the findings: `apps/web/src/trace/judgeOutcome.ts`; covered by `apps/web/src/trace/judgeOutcome.test.ts`
    _Requirements: 17.2_
  - [x] 17.2 `JudgeHeadline` strip with the green fixed clause: `apps/web/src/app/JudgeHeadline.tsx`; covered by `apps/web/src/app/JudgeHeadline.test.tsx`, `apps/web/tests/judge-first-10s.pw.ts`
    _Requirements: 17.1, 17.3, 17.5, 10.3_

- [x] 18. Export test (G-33)
  - [x] 18.1 Generated specs and object-URL download: `apps/web/scripts/gen-specs.mjs`, `apps/web/src/trace/specs.ts`
    _Requirements: 18.1, 9.6_
  - [x] 18.2 `ExportTest` section with note, disabled state and status line: `apps/web/src/app/ExportTest.tsx`; covered by `apps/web/tests/export-status.pw.ts`
    _Requirements: 18.2, 18.3, 18.4_

- [x] 19. How it works
  - [x] 19.1 Four steps and five differentiators: `apps/web/src/app/HowItWorks.tsx`
    _Requirements: 19.1, 19.2_

- [ ] 20. Test gaps found by the audit
  - [ ] 20.1 Assert the permanent banner text and the footer links by test; no test names the banner today
    _Requirements: 1.1, 1.4, 10.1_
