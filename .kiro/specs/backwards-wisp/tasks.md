# Implementation Plan: backwards-wisp

## Overview

Implement the backwards-focus reading-order hint across six phases: (1) the pure detection
module, (2) its unit and property tests, (3) step-text integration, (4) findings panel
integration, (5) maze integration, and (6) Playwright e2e evidence.

No changes to `packages/core/src/types.ts` or any file outside `apps/web/src/`.

## Tasks

- [x] 1. Create `backwardsFocus.ts` — the pure detection module
  - [x] 1.1 Add `ROW_TOLERANCE_PX = 8` as a named exported constant; implement the internal
    `isBefore(a, b, tolerance)` helper using the row-then-column reading-order rule
    - _Requirements: 1.4, 1.5, 1.6, 1.7_
  - [x] 1.2 Implement `backwardsFocusSteps(trace: Trace): BackwardsStep[]` applying all seven
    skip conditions (no preceding step, absent node, `isBody`, null rect, macro change,
    `inDialog` change, ring wrap-around) then flagging `Tab` and `Shift+Tab` steps against
    `isBefore`; the wrap-around skip (step 7a in the flag logic) collects all co-macro,
    co-dialog nodes, sorts them by `isBefore`, and skips a `Tab` step when source is
    reading-order-last and destination is reading-order-first (mirror for `Shift+Tab`)
    - _Requirements: 1.1, 1.2, 1.3, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_
  - [x] 1.3 Export `isBackwardsStep(backwards: BackwardsStep[], stepIndex: number): boolean`
    as a convenience look-up wrapper
    - _Requirements: 1.1_

- [x] 2. Unit and property tests — `backwardsFocus.test.ts`
  - [x] 2.1 Extend `syntheticTrace` (or add a local test helper) to accept `rect` overrides
    and a per-step `key` parameter, so fixtures can produce spatial arrangements and mixed
    keys without duplicating boilerplate
    - _Requirements: 8.1, 8.2_
  - [x] 2.2 Write explicit example tests: a forward-ordered three-element ring returns `[]`;
    step 2 moves backwards (Tab from x=100 to x=10, same row) → exactly one entry with
    `i === 2`; a step with null rect is excluded; a macro change is excluded; an `inDialog`
    change is excluded; a step keyed `'Enter'` is excluded; Shift+Tab that moves forward in
    reading order is flagged;
    the Email → Join → Email dialog ring (two nodes, same macro and inDialog): neither the
    forward step Email → Join nor the wrap-around step Join → Email is flagged (zero flags total)
    - _Requirements: 1.2, 1.3, 2.1, 2.3, 2.4, 2.6, 8.2_
  - [x]* 2.3 Write property test for Property 1 — Determinism: generate arbitrary traces,
    assert two successive calls return structurally equal arrays (fast-check, `numRuns: 200`)
    - **Property 1: Determinism**
    - **Validates: Requirements 8.4**
  - [x]* 2.4 Write property test for Property 2 — Empty on forward-ordered input: generate
    traces with rects in strictly ascending reading order, assert result is `[]`
    - **Property 2: Empty on forward-ordered input**
    - **Validates: Requirements 1.2, 1.3, 3.4, 8.5**
  - [x]* 2.5 Write property test for Property 3 — Skip null rects: generate traces with at
    least one null-rect step, assert that step index is absent from the result
    - **Property 3: Skip null rects**
    - **Validates: Requirements 2.1**
  - [x]* 2.6 Write property test for Property 4 — Skip body nodes: generate traces with at
    least one `isBody: true` endpoint, assert that step is absent from the result
    - **Property 4: Skip body nodes**
    - **Validates: Requirements 2.2**
  - [x]* 2.7 Write property test for Property 5 — Skip macro changes: generate traces with
    two macro ids and steps that cross between them, assert crossing steps absent from result
    - **Property 5: Skip macro-state changes**
    - **Validates: Requirements 2.3, 8.6**
  - [x]* 2.8 Write property test for Property 6 — Skip dialog changes: generate traces where
    source and destination differ in `inDialog`, assert those steps absent from result
    - **Property 6: Skip dialog changes**
    - **Validates: Requirements 2.4, 8.7**
  - [x]* 2.9 Write property test for Property 7 — Reversal flags all non-wrap steps; wrap-around is never flagged: generate N ≥ 3 nodes with rects in strictly forward reading order (p_1 … p_N), all sharing the same macro and inDialog; (a) produce Tab steps in reverse visit order p_N → … → p_1 and assert all N-1 steps are flagged; (b) append the wrap-around step p_1 → p_N and assert it is not flagged
    - **Property 7: Reversal flags all non-wrap steps; wrap-around is never flagged**
    - **Validates: Requirements 1.2, 2.7, 8.7**
  - [x]* 2.10 Write property test for Property 8 — Translation invariance: generate arbitrary
    traces with non-null rects, apply a random `{dx, dy}` offset to all rects, assert the
    set of flagged step indices is unchanged
    - **Property 8: Translation invariance**
    - **Validates: Requirements 1.4, 1.5, 1.6**

- [x] 3. Checkpoint — ensure all detection tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Step-text integration — extend `stepText.ts`
  - [x] 4.1 Add `backwardsFocus: boolean` to the `StepDescription` interface and add an
    optional third parameter `backwards?: BackwardsStep[]` (defaults to `[]`) to
    `describeStep`; when the step's 0-based index is in `backwards`, append
    `' — focus jumped backwards'` to the `text` field
    - _Requirements: 3.1, 3.2, 3.3, 3.4_
  - [x]* 4.2 Extend the existing `describeStep` unit tests (or add new cases in a colocated
    test file) to cover: a backwards step carries the annotation; a non-backwards step does
    not; calling with no third argument behaves identically to passing `[]`
    - _Requirements: 3.1, 3.2, 3.4_

- [x] 5. Findings panel integration — extend `Findings.tsx`
  - [x] 5.1 Import `backwardsFocusSteps` and derive `backwards` at render time; when
    `backwards.length > 0` render the `<section className="backwards-hint">` block
    (`data-testid="backwards-focus-summary"`, `aria-labelledby="backwards-hint-heading"`)
    with the singular/plural count sentence and the word "hint"; render nothing when
    `backwards.length === 0`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 7.1, 7.3_
  - [x]* 5.2 Add two cases to the existing `Findings.test.tsx` describe block: when
    `backwardsFocusSteps` returns N > 0 results, `[data-testid="backwards-focus-summary"]`
    is in the DOM and its text includes both the count and the word "hint"; when it returns
    `[]`, that element is absent
    - _Requirements: 5.1, 5.2_

- [x] 6. Maze integration — extend `Maze.tsx`
  - [x] 6.1 Inside `Maze`, compute `const backwards = useMemo(() => backwardsFocusSteps(trace), [trace])`
    and pass it as a prop to `Tile`
    - _Requirements: 4.1_
  - [x] 6.2 Implement the `BackwardsArrow` component: a `<g className={styles.backwardsArrow} aria-hidden="true">` containing `<title>Focus jumped backwards</title>` and an SVG `<path>` arrow; apply `styles.backwardsArrow` for the distinct colour + shape signal
    - _Requirements: 4.2, 4.3, 6.3_
  - [x] 6.3 Update `Tile` to accept `backwards: BackwardsStep[]` and conditionally render
    `<BackwardsArrow />` when `backwards.some(b => b.fromNode === tile.node || b.toNode === tile.node)` is true; `tile.focusIndex` is the DOM focus-order index from the NodeId's `#N` suffix and is NOT a step index — look up by `NodeId` instead; no animation or transition on the base `.backwardsArrow` class (the reduced-motion guard need only suppress any future motion added in CSS)
    - _Requirements: 4.1, 4.4, 4.5, 6.4_
  - [x] 6.4 Add a `.backwardsArrow` rule to `Maze.module.css` that pairs the arrow colour
    with no `transition` or `animation` property, so the reduced-motion invariant holds
    without JS inspection
    - _Requirements: 4.2, 4.4, 6.3_
  - [x]* 6.5 Extend `Maze.test.tsx` with two unit cases: a tile whose step index is in the
    backwards set renders a child with `<title>Focus jumped backwards</title>`; a tile not
    in the set does not
    - _Requirements: 4.1, 4.5_

- [x] 7. Checkpoint — ensure all unit and component tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Playwright e2e evidence
  - [x] 8.1 Extend `keyboard.pw.ts`: navigate to a step tile flagged as backwards and assert
    it contains a `<title>` with text `"Focus jumped backwards"`; assert the
    `backwards-focus-summary` section is reachable by Tab from the last finding entry;
    assert no element introduced by this feature carries a positive `tabindex`
    - _Requirements: 5.3, 6.2, 8.2_
  - [x] 8.2 Extend `reduced-motion.pw.ts`: with `reducedMotion: 'reduce'`, assert no
    `transition` or `animation` computed-style property is set on any `.backwardsArrow`
    element
    - _Requirements: 4.4, 6.4_
  - [x] 8.3 Confirm the existing `a11y.pw.ts` axe sweep (both themes) covers the new
    elements; run it and confirm zero serious/critical violations remain
    - _Requirements: 6.1_

- [x] 9. Smoke-test script — run the detector over real traces
  - [x] 9.1 Create `apps/web/scripts/smoke-backwards.mjs`: import the compiled `backwardsFocusSteps`
    (or run via `tsx`), read every `*.trace.json` from `traces/sample/` and (when present)
    `traces/golden/`, call `backwardsFocusSteps` on each, and print one line per file:
    `"<filename>: N steps flagged"`. Exit non-zero if any exception is thrown.
    - _Requirements: 8.11_
  - [x] 9.2 Run the script and record its output in a comment on the Issue. Confirm that the
    Email → Join → Email dialog ring in `cursed.sample.trace.json` contributes zero flags.
    This is a manual review gate; no automated assertion is added.
    - _Requirements: 8.11_
    - Done on `dev` ae29b7e (goldens from 116b166), output recorded in issue #180 (G-79): all four
      traces, the sample and the three goldens, report 0 steps flagged and the script exits 0.
      Sample step 8 (Tab from Join back to Email inside the dialog) is not flagged. An in-memory
      edit that moves sample step 4 back onto "Skip to cart" is flagged, so the detector is live.

- [x] 10. Fix review finding on PR #75: make reading order transitive
  - [x] 10.1 Replace the pairwise `isBefore` comparator in `backwardsFocus.ts` with
    `readingOrder`: anchor-based row clustering, then the total order (row, x, nodeId), used for
    both the wrap-around endpoints and the Tab/Shift+Tab before/after comparison
    - _Requirements: 1.4, 1.5, 1.6, 2.7_
  - [x] 10.2 Add the A(x20,y0)/B(x10,y5)/C(x0,y10) unit test and Property 9 (record-order
    independence, plus staggered rows) with `numRuns: 200`
    - _Requirements: 8.9_

## Notes

- Sub-tasks marked `*` are optional and can be skipped for a faster MVP; core detection,
  integration wiring, and Playwright evidence are not optional.
- All property tests must include the comment
  `// Feature: backwards-wisp, Property N: <property title>` and run with `numRuns: 200` or
  more (Requirement 8.9).
- No `test.skip`, `describe.skip`, `it.todo`, or empty test bodies (Requirement 8.10).
- `syntheticTrace` already defaults every step to `'Tab'` and every rect to `null`; the Task 2.1
  extension only needs to add per-step key overrides and optional rect values.
- The `.backwardsArrow` CSS class is the single source of colour; no raw hex in the component.
- [x] 11. Fix review finding from hades-codex: coincident positions are not movement
  - [x] 11.1 In `backwardsFocus.ts`, flag a step only when the destination's (row, x) is strictly before (Tab) or strictly after (Shift+Tab) the source's; keep NodeId only for stable ordering.
  - [x] 11.2 Add the A/B coincident, C farther right unit test and Property 10 (coincident positions are never flagged, numRuns 200).
- [x] 12. Page scroll never fakes a backwards jump (G-63, #103, `mate-kiro`, branch `kiro/scroll-rects`)
  - [x] 12.1 Write the failing tests first in `packages/explorer/src/recorder/scroll-rects.test.ts`: Property 11 (a seeded fast-check property, 200 runs) and a Tab walk down a long page whose rect y values strictly increase. Confirm that both fail on dev.
    - _Requirements: 9.1, 9.2; Property 11_
  - [x] 12.2 Store `rect` in document coordinates in `page-runtime.ts` `snapshot()`: `box.x + window.scrollX`, `box.y + window.scrollY`. Leave `backwardsFocus.ts`, `types.ts` and the schema unchanged.
    - _Requirements: 9.1, 9.3_
  - [x] 12.3 Mutation check (drop the scroll term, subtract it, apply it to x only), each restored after the run. Then run the explorer unit tests, the acceptance suite, the web tests and lint. Record a fresh `cursed-checkout-fixed` trace and run `apps/web/scripts/smoke-backwards.mjs` over it.
    - _Requirements: 9.2_
  - [x] 12.4 Review fix (Codex CHANGES on 1d95cc5): narrow Requirements 9.1 and 9.2 and Property 11 to scroll-stable elements, and add Requirement 9.5 for viewport-fixed and stuck sticky controls, with the review's counter-example. Spec text only: the tests already exercise only scroll-stable boxes.
    - _Requirements: 9.1, 9.2, 9.5; Property 11_

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3"] },
    { "id": 3, "tasks": ["2.1"] },
    { "id": 4, "tasks": ["2.2", "2.3", "2.4", "2.5", "2.6", "2.7", "2.8", "2.9", "2.10"] },
    { "id": 5, "tasks": ["3"] },
    { "id": 6, "tasks": ["4.1", "5.1", "6.1"] },
    { "id": 7, "tasks": ["4.2", "5.2", "6.2"] },
    { "id": 8, "tasks": ["6.3"] },
    { "id": 9, "tasks": ["6.4", "6.5"] },
    { "id": 10, "tasks": ["7"] },
    { "id": 11, "tasks": ["9.1"] },
    { "id": 12, "tasks": ["9.2"] },
    { "id": 13, "tasks": ["8.1", "8.2", "8.3"] },
    { "id": 14, "tasks": ["10.1"] },
    { "id": 15, "tasks": ["10.2"] },
    { "id": 16, "tasks": ["11.1"] },
    { "id": 17, "tasks": ["11.2"] },
    { "id": 18, "tasks": ["12.1"] },
    { "id": 19, "tasks": ["12.2"] },
    { "id": 20, "tasks": ["12.3"] },
    { "id": 21, "tasks": ["12.4"] }
  ]
}
```
