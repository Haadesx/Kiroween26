# Implementation Plan

`(G-12)` shell/trace/controls (`wp6-ui-shell`), `(G-22)` maze (`wp7-maze`), `(G-30)` costume pass
(`wp10-polish`), `(G-31)` dogfood (`wp11-dogfood`). Tasks 4–8 exist on `origin/wp/wp6-ui-shell` but
are **not merged into `dev`**, so they stay open. `[x]` = merged and verified on `dev` today.

- [x] 1. Contracts and inputs (G-04)
  - [x] 1.1 Read `packages/core/src/types.ts` and `traces/sample/cursed.sample.trace.json`; treat the trace as the only input (no backend) _(G-04)_
    _Requirements: 1.5, 9.1_
  - [x] 1.2 Confirm the bundled-trace glob and the three task ids (`cursed-checkout`, `cursed-checkout-fixed`, `haunted-settings`) plus the fixture paths under `/fixtures/` _(G-04)_
    _Requirements: 1.2, 9.3_

- [ ] 2. Static delivery (G-12, G-13)
  - [ ] 2.1 Vite build with the configured base path; asset URLs resolve under it; fixtures copied to `/fixtures/` and golden traces bundled from `traces/golden/` _(G-12)_
    _Requirements: 9.1, 9.3_
  - [ ] 2.2 "Not recorded yet" for a task with no bundled trace, and a readable error state for an invalid one — never a blank page _(G-12)_
    _Requirements: 9.4_

- [ ] 3. Theme tokens (G-12, then G-30)
  - [ ] 3.1 `src/theme/base.css` holds every colour as a token (default + high contrast); no raw hex in components _(G-12)_
    _Requirements: 8.1, 8.6_
  - [ ] 3.2 Verify contrast: text ≥ 4.5:1, large text and UI boundaries ≥ 3:1, in both themes _(G-12)_
    _Requirements: 8.1_
  - [ ] 3.3 `useHighContrast` toggles one root class; state announced in text, not colour alone _(G-12)_
    _Requirements: 7.1, 8.6_

- [ ] 4. Replay clock (G-12)
  - [ ] 4.1 `useReplay(trace)` → `{ cursor, playing, speed, toggle, next, prev, goToStep, setSpeed }`, cursor clamped to `1..max(steps.length, 1)`, one timeout per step (never an interval) _(G-12)_
    _Requirements: 7.4, 7.5_
  - [ ] 4.2 Every manual cue (arrow, button, jump link) pauses playback _(G-12)_
    _Requirements: 7.4_
  - [ ] 4.3 `useGlobalReplayKeys`: Space / ←/→ on the document; ignore form fields, modifier keys and Space on a focused button _(G-12)_
    _Requirements: 7.1, 7.3_

- [ ] 5. Trace list and sentence builder (G-12)
  - [ ] 5.1 `describeStep(trace, step)` as the only place the step sentence is built, with fallbacks for a missing node, a nameless control and no role _(G-12)_
    _Requirements: 4.1, 4.3_
  - [ ] 5.2 `StepList({ trace, currentStep })`: `<ol id="trace-list" aria-labelledby="trace-heading">`, one `<li id="step-N">` per step, `aria-current="step"` on exactly the cursor's _(G-12)_
    _Requirements: 4.1, 4.2, 4.4_
  - [ ] 5.3 Scroll the current step into view without stealing focus _(G-12)_
    _Requirements: 4.5_

- [ ] 6. Live region (G-12)
  - [ ] 6.1 One `aria-live="polite"` region announcing the step sentence and any finding entered for the first time, using `trace.explanation` verbatim _(G-12)_
    _Requirements: 5.1, 5.3_
  - [ ] 6.2 Announce once per step change and once per finding; stay silent otherwise _(G-12)_
    _Requirements: 5.2, 5.4_

- [ ] 7. Findings panel (G-12)
  - [ ] 7.1 `<h3>` per finding with `findingHeading`, the explanation as prose, and a "Jump to step" link to `#step-N` that cues the replay _(G-12)_
    _Requirements: 6.1, 6.2, 6.3_
  - [ ] 7.2 Empty state as a sentence ("No findings recorded for this task.") _(G-12)_
    _Requirements: 6.4_
  - [ ] 7.3 Truncation stated next to the findings when `stats.truncated` is true _(G-12)_
    _Requirements: 10.4_

- [ ] 8. Controls and layout (G-12)
  - [ ] 8.1 Header with name, tagline and the permanent "Bounded keyboard audit — not a WCAG certification" banner _(G-12)_
    _Requirements: 1.1, 10.1_
  - [ ] 8.2 Task picker, two-pane maze + trace area, findings, "Export test", "How it works", footer links _(G-12)_
    _Requirements: 1.2, 1.3, 1.4_
  - [ ] 8.3 Summon/Pause, Step back/forward, speed select (0.5×/1×/2×), Show fix, Try it yourself, high contrast — native controls only, visible focus ≥ 3:1 _(G-12)_
    _Requirements: 7.1, 7.2_
  - [ ] 8.4 "Try it yourself" opens the fixture with `rel="noreferrer"`; "Show fix" reveals the fixed trace or the exported test _(G-12)_
    _Requirements: 7.6_
  - [ ] 8.5 Skip link to the maze, logical tab order, no positive `tabIndex` _(G-12)_
    _Requirements: 8.2_

- [ ] 9. The SVG maze (G-22)
  - [ ] 9.1 `Maze({ trace, step, reducedMotion })` — room per macro, corridor per ring, wisp at the cursor node _(G-22)_
    _Requirements: 2.1, 3.1_
  - [ ] 9.2 `<svg role="img" aria-labelledby aria-describedby="trace-list">` with a `<title>` on every node _(G-22)_
    _Requirements: 2.3, 3.2_
  - [ ] 9.3 Finding language: blood-red trap + "No keyboard exit" sigil, purple warded circle + Esc door, tombstone, lantern path, fog patch — each with a text label _(G-22)_
    _Requirements: 2.2, 2.4_
  - [ ] 9.4 Reduced motion draws a static highlight and declares no transition or animation _(G-22)_
    _Requirements: 3.3, 8.5_
  - [ ] 9.5 Degenerate traces (one macro, no findings, one step) still produce a valid `<svg>`; the wisp moves without re-laying out the maze _(G-22)_
    _Requirements: 3.4, 2.5_

- [ ] 10. Accessibility and dogfood evidence (G-12, G-31)
  - [ ] 10.1 Playwright keyboard-only script over every control asserting focus, step changes and live-region text (AT6) _(G-12)_
    _Requirements: 11.1_
  - [ ] 10.2 `@axe-core/playwright` in both themes at 1280×720 and 360×640: serious/critical = 0 _(G-12)_
    _Requirements: 8.3, 11.2_
  - [ ] 10.3 Generated-trace rendering tests (Properties 1–6) at ≥ 200 runs _(G-12)_
    _Requirements: 11.3, 11.4_
  - [ ] 10.4 Dogfood task "reach Export test and activate it" against the built page: zero `trap`, zero `blocked` _(G-31)_
    _Requirements: 8.4, 9.2_

- [ ] 11. Costume pass (G-30)
  - [ ] 11.1 Rooms, sigils, tombstones, lantern path and fog drawn with CSS/SVG only (no images, no libraries) _(G-30)_
    _Requirements: 2.2_
  - [ ] 11.2 Keep every text and contrast guarantee after the polish; re-run axe and the dogfood task _(G-30)_
    _Requirements: 8.1, 8.3_
