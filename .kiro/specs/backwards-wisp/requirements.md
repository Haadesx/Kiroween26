# Requirements Document

## Introduction

The backwards-wisp feature adds a reading-order hint to the TabQuest web UI. When replaying a
recorded `Trace`, certain Tab steps land focus on an element that sits visually _before_ the
element that was just focused — and certain Shift+Tab steps land focus _after_. These steps hint at
a possible WCAG 2.4.3 Focus Order issue. The feature detects and annotates those steps.

This is a hint, never a verdict. The banner "Bounded keyboard audit — not a WCAG certification"
already in the header covers it; no additional disclaimer is added, and the existing disclaimer is
not removed.

**Scope:** `apps/web` only. No change to `packages/core/src/types.ts` or any other package.

The feature extends three existing surfaces from `haunted-ui`:

- the step text produced by `describeStep` (haunted-ui Requirement 4),
- the reversed-arrow mark on the maze step tile (haunted-ui Requirement 2), and
- the findings panel summary count (haunted-ui Requirement 6).

It follows the exact module pattern of `apps/web/src/trace/invisibleFocus.ts`.

## Glossary

- **BackwardsFocus_Detector** — the pure module `apps/web/src/trace/backwardsFocus.ts`.
- **BackwardsStep** — a step flagged by the BackwardsFocus_Detector as a potential focus-order hint.
- **reading order** — the total order (row, `rect.x` ascending, node id) over the nodes that share
  a `MacroId` and `inDialog`. Rows are assigned by anchor-based clustering: sort the `rect.y`
  values ascending (ties by node id) and start a new row whenever a `y` is at least
  `ROW_TOLERANCE_PX` below the first `y` of the current row. Rows are not chained, so the order is
  transitive and does not depend on the order of records in `trace.nodes`.
- **ROW_TOLERANCE_PX** — a named constant (default 8) used to decide whether two elements share a
  visual row. It is defined once in `backwardsFocus.ts` and never re-declared.
- **forwards** — a focus movement whose destination is after the source in reading order.
- **backwards** — a focus movement whose destination is before the source in reading order.
- **macro state** — one `MacroId`, the hash of a `DomSignature` representing a distinct DOM state.
- **step** — one entry in `Trace.steps`, carrying `i` (1-based), `key`, `node`, and `t`.

## Requirements

### Requirement 1: Detection logic

**User Story:** As a developer, I want a pure function that lists the BackwardsSteps in a Trace,
so that the UI can annotate them without duplicating the comparison logic.

#### Acceptance Criteria

1. THE BackwardsFocus_Detector SHALL export a function `backwardsFocusSteps(trace: Trace):
   BackwardsStep[]` that returns every step whose focus movement is in the wrong direction for its
   key, ordered by step index ascending.
2. WHEN the key of a step is `Tab`, THEN THE BackwardsFocus_Detector SHALL flag that step if and
   only if the destination `FocusSnapshot` is in reading order **before** the source
   `FocusSnapshot`.
3. WHEN the key of a step is `Shift+Tab`, THEN THE BackwardsFocus_Detector SHALL flag that step if
   and only if the destination `FocusSnapshot` is in reading order **after** the source
   `FocusSnapshot`.
4. THE BackwardsFocus_Detector SHALL treat two elements as being on the same visual row when
   they fall in the same row of the anchor-based clustering defined under "reading order" (the
   `y` is less than `ROW_TOLERANCE_PX` below the first `y` of the row).
5. WHEN two elements are on the same visual row, THEN THE BackwardsFocus_Detector SHALL determine
   reading order by comparing `rect.x` values, with smaller `x` being earlier.
6. WHEN two elements are on different visual rows, THEN THE BackwardsFocus_Detector SHALL determine
   reading order by comparing `rect.y` values, with smaller `y` being earlier.
7. THE BackwardsFocus_Detector SHALL define `ROW_TOLERANCE_PX` as a named exported constant with
   a default value of 8, and SHALL NOT use the literal number 8 anywhere else in the comparison
   logic.

### Requirement 2: Skip conditions

**User Story:** As a developer, I want the detector to ignore steps where the comparison is
meaningless, so that modals and missing data never produce spurious hints.

#### Acceptance Criteria

1. WHEN either the source or destination `FocusSnapshot.rect` is `null`, THEN THE
   BackwardsFocus_Detector SHALL NOT flag that step.
2. WHEN either the source or destination `FocusSnapshot.isBody` is `true`, THEN THE
   BackwardsFocus_Detector SHALL NOT flag that step.
3. WHEN the `MacroId` of the source step's node differs from the `MacroId` of the destination
   step's node, THEN THE BackwardsFocus_Detector SHALL NOT flag that step.
4. WHEN the `FocusSnapshot.inDialog` value changes between the source step and the destination
   step, THEN THE BackwardsFocus_Detector SHALL NOT flag that step.
5. WHEN the step is the first step in the trace (there is no preceding step to compare against),
   THEN THE BackwardsFocus_Detector SHALL NOT flag that step.
6. WHEN a step's `key` is neither `Tab` nor `Shift+Tab`, THEN THE BackwardsFocus_Detector SHALL
   NOT flag that step.
7. WHEN a `Tab` step's destination is the first node in reading order AND its source is the last
   node in reading order, among all nodes observed in the trace that share the same `MacroId` AND
   the same `inDialog` value as those two nodes, THEN THE BackwardsFocus_Detector SHALL NOT flag
   that step (this is a ring wrap-around, not a backwards jump). The mirror rule applies for
   `Shift+Tab`: WHEN the source is the first node in reading order AND the destination is the last
   node in reading order among those same co-macro, co-dialog nodes, THEN the step SHALL NOT be
   flagged. For this check, "first in reading order" means the first node in the same
   (row, x, node id) order used for flagging, and "last" means the last node in that order.

### Requirement 3: Step text annotation

**User Story:** As a screen-reader user replaying a trace, I want to hear when focus jumped
backwards so that I understand the potential issue without seeing the maze.

#### Acceptance Criteria

1. WHEN `describeStep` produces text for a step that is a BackwardsStep, THEN THE
   BackwardsFocus_Detector SHALL append `" — focus jumped backwards"` to the step's `text` field,
   after the existing step description.
2. WHEN `describeStep` produces text for a step that is not a BackwardsStep, THEN THE
   BackwardsFocus_Detector SHALL NOT append any backwards annotation to that step's text.
3. THE system SHALL use the exact phrase `"— focus jumped backwards"` (em dash, space, then the
   phrase) and SHALL NOT vary the wording.
4. WHEN no BackwardsStep exists in a trace, THEN the step text for every step SHALL be identical to
   the text produced before this feature was introduced.

### Requirement 4: Maze mark

**User Story:** As a sighted viewer, I want a visual mark on each backwards step tile in the maze,
so that potential focus-order issues are visible at a glance.

#### Acceptance Criteria

1. WHEN a step tile in the maze represents a BackwardsStep, THEN the maze SHALL render a
   reversed-arrow sigil on that tile.
2. WHEN the reversed-arrow sigil is rendered, THEN it SHALL be paired with a colour distinct from
   the tile's default colour AND a text label (or SVG `<title>`), so that colour is not the only
   signal.
3. WHEN the reversed-arrow sigil is rendered, THEN the containing `<svg>` node or tile SHALL
   include a `<title>` or `aria-label` naming it as a backwards focus step.
4. WHEN `prefers-reduced-motion: reduce` is active, THEN the maze SHALL draw the reversed-arrow
   sigil as a static mark and SHALL NOT apply a transition or animation to it.
5. WHEN a step tile does not represent a BackwardsStep, THEN the maze SHALL render it without
   the reversed-arrow sigil.

### Requirement 5: Findings panel summary

**User Story:** As a developer fixing a site, I want to see a count of backwards-focus steps in
the findings panel, so that I know the scope of the potential focus-order issue at a glance.

#### Acceptance Criteria

1. WHEN at least one BackwardsStep exists in the trace, THEN the findings panel SHALL render a
   summary line reading "N steps where focus jumped backwards", where N is the exact count of
   BackwardsSteps.
2. WHEN no BackwardsStep exists in the trace, THEN the findings panel SHALL NOT render the
   backwards-focus summary line.
3. WHEN the backwards-focus summary line is rendered, THEN it SHALL be reachable by keyboard tab
   order and by heading or link navigation without using a mouse.
4. WHEN the backwards-focus summary line is rendered, THEN it SHALL be described as a hint using
   the word "hint" or equivalent phrasing, and SHALL NOT use the word "violation", "error", or
   "verdict".

### Requirement 6: Accessibility bar

**User Story:** As the team, we want the backwards-wisp changes to meet the same accessibility bar
as the rest of the UI, so that adding a hint does not introduce a new barrier.

#### Acceptance Criteria

1. WHEN `@axe-core/playwright` runs on the page after this feature is added, THEN it SHALL report
   zero serious or critical violations in both the default and high-contrast themes.
2. WHEN the page is operated keyboard-only after this feature is added, THEN every new element
   introduced by this feature SHALL be reachable in logical tab order, with a visible focus
   indicator meeting 3:1 contrast against both themes.
3. WHEN the page renders in either theme, THEN any colour used for the reversed-arrow sigil SHALL
   be paired with a shape or text label so that colour is not the only distinguishing signal.
4. WHEN `prefers-reduced-motion: reduce` is active, THEN the reversed-arrow sigil SHALL appear as
   a static element; the trace list and findings panel SHALL still update as the cursor changes.

### Requirement 7: Wording guardrail

**User Story:** As the team, we want the UI to describe backwards-focus hints accurately, so that
judges understand these are hints and not binding verdicts.

#### Acceptance Criteria

1. THE system SHALL describe backwards-focus hints as hints and SHALL NOT present them as
   violations, errors, or proof that a site fails WCAG 2.4.3.
2. THE system SHALL NOT remove or modify the existing "Bounded keyboard audit — not a WCAG
   certification" banner when adding this feature.
3. WHEN the backwards-focus count or annotation is shown, THEN the UI SHALL use the established
   copy ("focus jumped backwards", "N steps where focus jumped backwards") and SHALL NOT introduce
   synonyms that imply a verdict.

### Requirement 8: Module and test structure

**User Story:** As a reviewer, I want the new module to follow the established pattern, so that the
codebase stays consistent and the tests cover the correctness properties.

#### Acceptance Criteria

1. THE system SHALL place all detection logic in `apps/web/src/trace/backwardsFocus.ts`, following
   the same module structure as `apps/web/src/trace/invisibleFocus.ts`.
2. THE system SHALL place all tests in the colocated file
   `apps/web/src/trace/backwardsFocus.test.ts`, following the structure of
   `apps/web/src/trace/invisibleFocus.test.ts`.
3. THE system SHALL NOT modify `packages/core/src/types.ts` or any file outside `apps/web/src/`.
4. WHEN the property tests run, THEN `backwardsFocusSteps(trace)` called twice on the same trace
   SHALL return the same result (pure and deterministic).
5. WHEN the property tests run with all rects strictly in reading order and no key reversals, THEN
   `backwardsFocusSteps(trace)` SHALL return an empty array.
6. WHEN the property tests run with a step whose macro state changes or whose `inDialog` value
   changes, THEN `backwardsFocusSteps(trace)` SHALL NOT include that step in its result.
7. WHEN the property tests run with N ≥ 3 nodes whose `rect` values are in strictly forward
   reading order (positions p_1, p_2, …, p_N from earliest to latest), and the Tab steps visit
   them in reverse order (p_N → p_{N-1} → … → p_1), THEN `backwardsFocusSteps` SHALL flag every
   one of the N-1 steps in that reversed sequence. Furthermore, WHEN the wrap-around step
   p_1 → p_N is appended to that sequence, THEN `backwardsFocusSteps` SHALL NOT flag that
   wrap-around step.
8. WHEN the property tests run and an identical `{dx, dy}` offset is added to every rect, THEN
   the set of flagged steps SHALL be unchanged (translation invariance).
9. THE system SHALL run property tests with `numRuns` of at least 200 runs.
10. THE system SHALL NOT use `test.skip`, `describe.skip`, `it.todo`, or empty test bodies.
11. THE system SHALL provide a smoke-test script that runs `backwardsFocusSteps` over every
    trace file in `traces/sample/` (and `traces/golden/` when that directory exists) and prints,
    for each trace, the filename and the count of flagged steps. The script SHALL exit non-zero if
    any exception is thrown. Its output SHALL be reviewed by a human to confirm that dialog ring
    wrap-around steps (e.g., the Email → Join → Email ring in `cursed.sample.trace.json`) produce
    zero flags. This is a manual-review gate, not an automated assertion.

### Requirement 9: Page scroll never fakes a backwards jump (G-63, #103)

**User Story:** As a developer auditing a long form, I want a forward Tab that scrolls the page to
stay a forward move, so that the hint does not report a focus-order problem that is not there.

**Context.** The detector compares each node's `rect`, and each node's rect is captured once, at the
moment that node was first focused. Before G-63 the recorder stored `getBoundingClientRect()`, which is
relative to the *viewport*. On `?fixed=1`, closing the promo scrolls the page about 490 px, so
Checkout was captured at y=573 and 'Ship to' at y=337. A forward Tab then looked like "focus jumped
backwards". The frozen `FocusSnapshot` has no scroll-offset field, so the detector cannot correct for
scroll itself. The fix therefore belongs in the recorder (keyboard-explorer Requirement 2.7). This
requirement amends Requirement 8.3, which limited the original feature to `apps/web/src/`: G-63
changes `packages/explorer/src/recorder/page-runtime.ts` and no file in `apps/web`.

#### Acceptance Criteria

1. THE BackwardsFocus_Detector SHALL receive `FocusSnapshot.rect` values in document coordinates
   (the element's box position relative to the top-left of the document), as produced by
   keyboard-explorer Requirement 2.7. For a scroll-stable element, that is an element whose
   document position does not change when the window scrolls (normal flow, `relative` or
   `absolute` positioning without a `fixed` or stuck `sticky` ancestor), this value is
   independent of the window's scroll position.
2. WHEN a Tab moves focus from a scroll-stable element to a scroll-stable element that is lower
   on the page, and the window scrolls between the two captures, THEN THE
   BackwardsFocus_Detector SHALL NOT flag that step.
3. THE system SHALL NOT change `backwardsFocus.ts`, `packages/core/src/types.ts` or
   `trace.v1.json` for this requirement: only the recorder's coordinate space changes.
4. Known limit: scrolling inside an inner scroll container (an element with `overflow: auto`, not
   the window) still shifts the captured rects of the elements inside it, and can still produce a
   false hint. The window scroll is the case reported in #103 and the common case for long forms.
5. Known limit: a scroll-dependent element, that is a viewport-fixed control (`position: fixed`)
   or a `position: sticky` control while it is stuck, keeps its *viewport* position as the window
   scrolls, so its document position changes with scroll and its captured rect depends on the
   scroll position at capture time. A step to or from such an element can still produce a false
   hint, or hide a real one. Example from the G-63 review (Codex on 1d95cc5): a fixed button at
   viewport y=50 captured at scrollY=1000 records y=1050; a field visibly below it at viewport
   y=150 captured at scrollY=750 records y=900, so the Tab from the button to the field is
   flagged. With both captures at scrollY=750 the same Tab is not flagged. Criteria 1 and 2 make
   no promise for these elements. (CSS Positioned Layout Level 3, `position` property.)
