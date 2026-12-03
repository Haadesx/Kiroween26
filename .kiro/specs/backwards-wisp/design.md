# Design Document

## Overview

The backwards-wisp feature adds a reading-order hint to the TabQuest web UI. During a trace
replay, some Tab steps land focus on an element that sits visually earlier on the page than the
element that just had focus — and some Shift+Tab steps move focus later. These steps are a hint
that the site may have a WCAG 2.4.3 Focus Order issue.

The feature is intentionally lightweight: a pure detection module, three integration points inside
`apps/web`, and no changes to the frozen type contracts. The hint is never presented as a verdict,
and the existing "Bounded keyboard audit — not a WCAG certification" banner is not touched.

The design follows the same module pattern as `apps/web/src/trace/invisibleFocus.ts`:

- A pure, side-effect-free detection function (`backwardsFocusSteps`) lives in one file and is
  imported by every consumer.
- One place builds the step sentence (`describeStep` in `stepText.ts`), so the trace list, the
  live region, and the tests never disagree.
- The maze and the findings panel are integration consumers only; they call the detection function
  and render what it returns.

## Architecture

```mermaid
flowchart TD
  TRACE["Trace (from loadTraces)"]

  BF["trace/backwardsFocus.ts\nbackwardsFocusSteps(trace)\nisBackwardsStep(backwards, stepIndex)"]
  TRACE --> BF

  ST["trace/stepText.ts\ndescribeStep(trace, step, backwards?)"]
  BF --> ST
  TRACE --> ST

  SL["trace/StepList.tsx"]
  ST --> SL

  LR["aria-live region (App.tsx)"]
  ST --> LR

  MAZE["maze/Maze.tsx\nuseMemo(() => backwardsFocusSteps(trace))"]
  BF --> MAZE
  TRACE --> MAZE

  FP["app/Findings.tsx\nbackwards summary section"]
  BF --> FP
  TRACE --> FP
```

Data flows one way: `Trace` in, derived arrays out. `backwardsFocusSteps` is called once per trace
render (memoised in `Maze`, derived at render time in `Findings` and `StepList`). No component
holds detection state; every consumer computes or receives the same list from the same function.

## Components and Interfaces

### `apps/web/src/trace/backwardsFocus.ts` (new)

The entire detection logic lives here. No component imports from anywhere else for this feature.

```ts
import type { Key, NodeId, Trace } from '@tabquest/core';

/** Elements whose rects differ in y by less than this are on the same visual row. */
export const ROW_TOLERANCE_PX = 8;

export interface BackwardsStep {
  /** 0-based index into trace.steps. */
  stepIndex: number;
  /** trace.steps[stepIndex].i — 1-based step number for display. */
  i: number;
  /** 'Tab' | 'Shift+Tab' — the only keys that can produce a backwards step. */
  key: Key;
  fromNode: NodeId;
  toNode: NodeId;
  fromRect: { x: number; y: number; w: number; h: number };
  toRect:   { x: number; y: number; w: number; h: number };
}

/**
 * Returns every step whose focus movement is against reading order for its key,
 * ordered by stepIndex ascending. Pure and deterministic.
 *
 * Reading order: the total order (row, x, nodeId) over the co-nodes; see readingOrder(). NodeId is
 * only a stable tie-break (wrap endpoints). A step is flagged when the destination's (row, x) is
 * strictly before (Tab) or strictly after (Shift+Tab) the source's; coincident spots are never flagged.
 *
 * A step is skipped when any skip condition applies (see Requirement 2).
 */
export function backwardsFocusSteps(trace: Trace): BackwardsStep[];

/**
 * True when the step at stepIndex (0-based) appears in the backwards set.
 * Convenience wrapper for the maze tile renderer and describeStep.
 */
export function isBackwardsStep(backwards: BackwardsStep[], stepIndex: number): boolean;
```

**Internal helper** (not exported):

```ts
/**
 * Orders nodes in reading order: the total order (row, x, nodeId).
 * Rows are assigned by anchor-based clustering: sort by y (ties by nodeId); a new row starts
 * when a y is >= ROW_TOLERANCE_PX below the FIRST y of the current row (never chained from the
 * previous element). A pairwise "within tolerance" comparator is not transitive:
 * A(x20,y0), B(x10,y5), C(x0,y10) gives B<A, C<B and A<C, so it must not be used for sorting.
 */
function readingOrder(
  nodes: { nodeId: NodeId; rect: { x: number; y: number } }[],
): { nodeId: NodeId; row: number; x: number }[];
```

**Flag logic** for each step `steps[k]` (0-based index `k`, previous step at `k - 1`):

1. Skip if `k === 0` (no preceding step).
2. Skip if either node id is not present in `trace.nodes`.
3. Skip if `steps[k - 1]` node's `focus.isBody` or `steps[k]` node's `focus.isBody` is `true`.
4. Skip if `steps[k - 1]` node's `focus.rect` is `null` or `steps[k]` node's `focus.rect` is `null`.
5. Skip if `trace.nodes[from].macro !== trace.nodes[to].macro`.
6. Skip if `trace.nodes[from].focus.inDialog !== trace.nodes[to].focus.inDialog`.
7. Skip if `steps[k].key` is not `'Tab'` or `'Shift+Tab'`.
7a. **Wrap-around skip.** Collect every node in `trace.nodes` that shares the same `macro` and `inDialog` as the `from` node. Order them with `readingOrder` to get the reading-order sequence. For a `Tab` step, skip if the `from` node is the last element of that sequence AND the `to` node is the first. For a `Shift+Tab` step, skip if the `from` node is the first element AND the `to` node is the last. This prevents every ring's natural wrap-around from being flagged.

    _Example — the Email/Join dialog ring in `cursed.sample.trace.json`:_ both nodes share the same `macro` and `inDialog`. After ordering with `readingOrder`, suppose Email is first and Join is last. The Tab step Join → Email is a wrap-around (source = last, destination = first) and is not flagged, even though Email is visually before Join. The step Email → Join (forward) is not flagged either. Neither wrap step nor forward step produces a hint.

8. For `'Tab'`: flag if the `to` node precedes the `from` node in the same `readingOrder` sequence (both are co-nodes, so both have a position) — destination is before source.
9. For `'Shift+Tab'`: flag if the `from` node precedes the `to` node in that sequence — destination is after source (moved forward, not backward).

### `apps/web/src/trace/stepText.ts` (modified)

Add an optional third parameter to `describeStep`:

```ts
export function describeStep(
  trace: Trace,
  step: Trace['steps'][number],
  backwards?: BackwardsStep[],   // defaults to [] when omitted
): StepDescription;
```

When the step's 0-based index is in the `backwards` list, append `' — focus jumped backwards'`
to the `text` field. All existing call sites pass two arguments and are unaffected.

The `StepDescription` interface gains one new field:

```ts
export interface StepDescription {
  i: number;
  name: string;
  role: string;
  inDialog: string | null;
  invisibleFocus: boolean;
  /** True when this step is in the backwards set passed to describeStep. */
  backwardsFocus: boolean;
  text: string;
}
```

### `apps/web/src/maze/Maze.tsx` (modified)

Inside the `Maze` component, derive the backwards list once and pass it down to `Tile`:

```ts
const backwards = useMemo(() => backwardsFocusSteps(trace), [trace]);
```

The `Tile` component receives one additional prop:

```ts
function Tile({ tile, current, backwards }: {
  tile: TileLayout;
  current: boolean;
  backwards: BackwardsStep[];
})
```

The `backwards` prop is searched by `NodeId` (not by `focusIndex`): the sigil is shown when `backwards.some(b => b.fromNode === tile.node || b.toNode === tile.node)`.

When `backwards.some(b => b.fromNode === tile.node || b.toNode === tile.node)` is true — that is, when the tile's `NodeId` appears as either the source or destination of any backwards step — render a `BackwardsArrow` sigil inside the tile group. `isBackwardsStep` is not the right helper here because it looks up by step index, not by node; the tile represents a focus position, and multiple steps may visit it. The correct check is whether the node appears in the backwards set at all, so the sigil marks "this position was involved in a backwards jump".

```tsx
function BackwardsArrow() {
  return (
    <g className={styles.backwardsArrow} aria-hidden="true">
      <title>Focus jumped backwards</title>
      {/* SVG <path> arrow pointing left-and-up, e.g. M8 0 L0 8 L8 16 M0 8 H18 */}
      <path d="M10 2 L2 10 L10 18 M2 10 H20" />
    </g>
  );
}
```

Design rules for the sigil:

- Rendered as a `<path>`, not a text glyph, so it scales with the SVG.
- Has a `<title>Focus jumped backwards</title>` as a tooltip for sighted users hovering in SVG-aware browsers, but this is NOT the accessible label — the element is `aria-hidden="true"` and screen readers skip it entirely. The accessible annotation is carried by the tile's existing `title` attribute (the `title` text already appended by `describeStep`), which the maze's `aria-describedby="trace-list"` structure exposes to screen readers via the trace list.
- Uses `styles.backwardsArrow` — a CSS class that pairs a distinct colour with the shape, so colour
  is never the only signal (the arrow shape is the second signal).
- When `reducedMotion` is true (passed through `Maze` → `Tile`), the class applies no transition
  or animation; the base `.backwardsArrow` class is always static and the `reducedMotion` guard
  only needs to suppress any future motion added in CSS.

Because `BackwardsArrow` is `aria-hidden`, Requirement 4.3's "naming it as a backwards focus step" obligation is met by the tile's `title` text (from `describeStep`), not by the SVG `<title>` inside the sigil.

Tile `title` text reflects the annotation regardless of rendering: the backwards annotation is
already carried in `describeStep`'s `text` field (which the tile `title` is built from), so no
separate title update is required.

### `apps/web/src/app/Findings.tsx` (modified)

Import `backwardsFocusSteps` and render a summary section when `backwards.length > 0`:

```tsx
import { backwardsFocusSteps } from '../trace/backwardsFocus';

// inside Findings:
const backwards = trace === null ? [] : backwardsFocusSteps(trace);
```

Rendered output (after the existing findings list):

```tsx
{backwards.length > 0 ? (
  <section
    className="backwards-hint"
    aria-labelledby="backwards-hint-heading"
    data-testid="backwards-focus-summary"
  >
    <h3 id="backwards-hint-heading">Focus order hints</h3>
    <p>
      {backwards.length === 1
        ? '1 step where focus jumped backwards'
        : `${backwards.length} steps where focus jumped backwards`}
      {' '}(Tab moved earlier in reading order, or Shift+Tab moved later).
      This is a hint about focus order, not a finding.
    </p>
  </section>
) : null}
```

Hidden when `backwards.length === 0`: the section is not rendered, so it is never an empty
landmark. Keyboard-reachable via natural tab order as part of the `findings` section. Heading
navigation reaches the `<h3>`.

## Data Models

No changes to `packages/core/src/types.ts`. No new `FindingKind`. The feature operates entirely
on the existing `Trace`, `FocusSnapshot`, `NodeId`, and `MacroId` types.

New data introduced by this feature lives only in `apps/web`:

| Identifier | Type | Location |
|---|---|---|
| `ROW_TOLERANCE_PX` | `number` constant | `backwardsFocus.ts` |
| `BackwardsStep` | interface | `backwardsFocus.ts` |
| `StepDescription.backwardsFocus` | `boolean` field (additive) | `stepText.ts` |

The `BackwardsStep` interface holds only the information its consumers need: the 0-based step
index (for `isBackwardsStep` lookups), the 1-based display index, the key, and the two rects. No
mutable state is added anywhere.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a
system — essentially, a formal statement about what the system should do. Properties serve as the
bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Determinism

For any `Trace`, calling `backwardsFocusSteps(trace)` twice returns structurally equal arrays
(same length, same `stepIndex` values in the same order).

**Validates: Requirements 8.4**

### Property 2: Empty on forward-ordered input

For any `Trace` where every consecutive Tab step moves strictly forward in reading order (rect y
strictly increases across rows, or y within `ROW_TOLERANCE_PX` and x strictly increases within a
row), `backwardsFocusSteps` returns `[]`.

**Validates: Requirements 1.2, 1.3, 3.4, 8.5**

### Property 3: Skip null rects

For any `Trace` where any step has a `null` rect on either its source or destination node,
that step does not appear in the result of `backwardsFocusSteps`.

**Validates: Requirements 2.1**

### Property 4: Skip body nodes

For any `Trace` where either the source or destination node has `isBody: true`, that step does
not appear in the result of `backwardsFocusSteps`.

**Validates: Requirements 2.2**

### Property 5: Skip macro-state changes

For any `Trace` where `trace.nodes[from].macro !== trace.nodes[to].macro` for a step, that step
does not appear in the result of `backwardsFocusSteps`.

**Validates: Requirements 2.3, 8.6**

### Property 6: Skip dialog changes

For any `Trace` where `trace.nodes[from].focus.inDialog !== trace.nodes[to].focus.inDialog` for a
step, that step does not appear in the result of `backwardsFocusSteps`.

**Validates: Requirements 2.4, 8.7**

### Property 7: Reversal flags all non-wrap steps; wrap-around is never flagged

Given N ≥ 3 nodes whose `rect` values are in strictly forward reading order (positions p_1,
p_2, …, p_N from earliest to latest in the `isBefore` comparator), and all nodes sharing the
same `macro` and `inDialog`:

- Visiting them in reverse order produces N-1 Tab steps (p_N → p_{N-1} → … → p_1). Every one
  of those N-1 steps is flagged by `backwardsFocusSteps` because each destination is before its
  source in reading order and no step qualifies as a wrap-around (the source is not the last
  element and the destination is not the first element simultaneously, except for p_2 → p_1 — but
  p_2 is not the last in reading order, so the wrap-around skip does not apply).
- Appending the wrap-around step p_1 → p_N (source = reading-order first, destination = reading-
  order last) adds no flag: this step is exempted by the wrap-around skip condition (step 7a).

**Validates: Requirements 1.2, 2.7, 8.7**

### Property 8: Translation invariance

For any `Trace`, adding the same `{dx, dy}` offset to every rect in `trace.nodes` does not change
which steps appear in the result of `backwardsFocusSteps`.

**Validates: Requirements 1.4, 1.5, 1.6**

### Property 9: Record-order independence

For any `Trace`, permuting the insertion order of the entries of `trace.nodes` does not change
which steps appear in the result of `backwardsFocusSteps`. This holds because reading order is
the total order (row, x, nodeId) with rows from anchor-based clustering, including for nodes
staggered so that each is within `ROW_TOLERANCE_PX` of its neighbour but the chain spans more.

**Validates: Requirements 1.4, 1.5, 1.6, 2.7

### Property 10: Coincident positions are not movement

For any Trace, a step between two nodes whose (row, x) are identical is never in the result of
`backwardsFocusSteps`, for both Tab and Shift+Tab. NodeId only orders such nodes for stable wrap-around endpoints; it never decides whether focus moved.

**Validates: Requirements 1.4, 1.5, 1.6**

### Property 11: Window scroll does not move a captured rect (G-63)

For any scroll-stable element (Requirement 9.1: its document position does not change when the
window scrolls) and any two window scroll positions, the `rect` the recorder captures for that
element is the same at both positions and equals the element's document position. The test
exercises absolutely positioned boxes and normal-flow buttons in a static document. It makes no
claim for viewport-fixed or stuck sticky elements, or for elements inside an inner scroll
container (Requirements 9.4 and 9.5). Property 8
(translation invariance) makes the detector immune to one offset shared by every rect. Property 11
removes the case Property 8 cannot help with: different offsets for different rects, one per capture.
It is a property of the recorder, so it lives in
`packages/explorer/src/recorder/scroll-rects.test.ts` (keyboard-explorer Property 18), not in
`backwardsFocus.test.ts`.

**Validates: Requirements 9.1, 9.2**

## Error Handling

- A `Trace` with zero steps returns `[]` from `backwardsFocusSteps` without throwing. No
  consumer reaches `steps[-1]`.
- A node ID in `steps[k].node` that is absent from `trace.nodes` causes that step to be skipped
  (the skip-conditions check for node presence before dereferencing). No `undefined` access.
- A `Trace` where every node has `rect: null` (a synthetic test trace) returns `[]`.
- `describeStep` with a missing `backwards` argument defaults to `[]`, making the third parameter
  safe to omit. No existing call site breaks.
- `Findings` renders nothing for the backwards section when `trace` is `null`, matching the
  existing null-guard pattern for all trace-derived values.

## Testing Strategy

### Unit tests — `apps/web/src/trace/backwardsFocus.test.ts`

Mirrors the structure of `invisibleFocus.test.ts`. Uses `syntheticTrace` (extended to accept
`rect` overrides and a `keys` parameter so each step can carry a different key) for deterministic
fixtures.

Explicit example tests cover:

- A three-element ring with no backwards steps returns `[]`.
- A three-element ring where step 2 moves backwards (Tab from element B at x=100 to element A at
  x=10, same y) returns exactly one entry with `i === 2`.
- A step with a null rect is excluded.
- A step whose macro changes is excluded.
- A step whose `inDialog` changes is excluded.
- A step with key `'Enter'` is excluded.
- Shift+Tab: a step that moves focus from x=10 to x=100 (forward in reading order) is flagged.

Property tests (fast-check, `numRuns: 200`):

- **Property 1 (Determinism):** generate arbitrary traces, assert structural equality of two calls.
- **Property 2 (Empty on forward input):** generate traces with rects arranged in strictly
  ascending reading order, assert result is `[]`.
- **Property 3 (Skip null rects):** generate traces with at least one null-rect step, assert that
  step index is absent from result.
- **Property 4 (Skip body nodes):** generate traces with at least one `isBody: true` endpoint,
  assert absent from result.
- **Property 5 (Skip macro changes):** generate traces with two macro ids and steps that cross
  between them, assert crossing steps absent from result.
- **Property 6 (Skip dialog changes):** generate traces where source and destination have
  different `inDialog` values, assert absent from result.
- **Property 7 (Reversal + wrap-around):** generate N ≥ 3 nodes with rects in strictly forward reading order, all sharing the same `macro` and `inDialog`. Produce Tab steps in reverse visit order (p_N → p_{N-1} → … → p_1), assert all N-1 steps are flagged. Then append the wrap-around step p_1 → p_N and assert it is not flagged.
- **Property 8 (Translation invariance):** generate arbitrary traces with non-null rects, generate
  a random `{dx, dy}`, apply offset to all rects, assert same set of flagged step indices.
- **Property 9 (Record-order independence):** (a) generate arbitrary traces, rebuild
  `trace.nodes` in a shuffled insertion order, assert the same flagged step indices; (b) generate
  nodes on staggered y offsets (each 1..`ROW_TOLERANCE_PX`-1 px below the previous, so the chain
  spans more than the tolerance), random Tab/Shift+Tab visits, shuffle the records, assert the
  result is unchanged. A unit test covers the A(x20,y0), B(x10,y5), C(x0,y10) example.
- **Property 10 (Coincident positions):** generate two nodes with identical rect position plus a third at an arbitrary position, random Tab/Shift+Tab visits, assert no step between the two coincident nodes is flagged. A unit test covers A, B coincident and C farther right (Tab B to A, Shift+Tab A to B).

Each property test carries the comment:

```ts
// Feature: backwards-wisp, Property N: <property title>
```

### Unit tests — `apps/web/src/app/Findings.test.tsx` (extended)

Two new cases added to the existing `describe` block:

1. When `backwardsFocusSteps` returns N > 0 results, the element
   `[data-testid="backwards-focus-summary"]` is in the DOM and its text includes both the count
   and the word "hint".
2. When `backwardsFocusSteps` returns `[]`, that element is absent from the DOM.

### Playwright tests — keyboard-only script (extended)

The existing keyboard-only walkthrough in `apps/web` is extended with:

1. Navigate to a step tile whose 0-based index is flagged as backwards. Assert the tile contains a
   `<title>` element with text `"Focus jumped backwards"`.
2. Assert the backwards-focus summary section is reachable by Tab from the last finding entry.
3. Assert no element introduced by this feature has a positive `tabindex`.
4. With `contextOptions.reducedMotion: 'reduce'`, assert no `transition` or `animation` property
   is set on the `.backwardsArrow` element (computed style check).

### axe — both themes

The existing axe sweep (default theme and high-contrast theme) covers the new elements without
modification; no new axe test file is added. Violations in the new section or the maze sigil fail
the existing test.
