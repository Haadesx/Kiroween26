# Design Document

## Overview

`packages/explorer` has two halves that meet at a `Page`:

- **recorder** (`src/recorder/**`) — a function shipped into the page (`page-runtime.ts`) that owns
  selectors, accessible names, the tabbable set, `:focus-visible` evaluation and the FNV-1a hash; and
  a Node-side wrapper (`index.ts`) that installs it, presses keys, stabilises and snapshots.
- **explorer** (`explore.ts`, `reset.ts`, `writeTrace.ts`) — the two-level bounded search that turns
  presses into a `Trace`, and the dependency-free writer.

Split of ownership: `recorder/**` is `wp2-recorder` (G-11), `explore.ts`/`reset.ts`/`writeTrace.ts`
are `hades-codex` (G-20). `src/index.ts` re-exports both, and it is the only public surface:
`installRecorder`, `stabilize`, `snapshotFocus`, `pressKey`, `domSignature`, `visibleText`,
`focusLog`, `explore`, `writeTrace`.

## Architecture

```mermaid
sequenceDiagram
  participant E as explore.ts
  participant R as reset.ts (withFreshPage)
  participant C as recorder/index.ts
  participant P as page-runtime.ts (in page)
  participant W as writeTrace.ts

  E->>R: withFreshPage(browser, url, deadline, run)
  R->>C: installRecorder(page)  // addInitScript + evaluate
  R->>P: goto(url, { waitUntil: 'load' })
  R->>C: stabilize(page)        // 2 × rAF
  E->>C: pressKey(page, 'Tab')  // page.keyboard.press + 2 × rAF
  C->>P: snapshotFocus → FocusSnapshot
  E->>C: domSignature(page)     // url, dialogs, expanded, focusableHash
  C->>P: signature → DomSignature
  E->>E: stateHash(sig) = MacroId, queue state
  E->>C: pressKey(page, 'Enter') // probe, fresh context + replay prefix
  E->>E: core.classify(graph, start, goalNodes, nodes, truncated)
  E->>W: writeTrace(trace, path)
```

Two levels, in this order for every discovered macro state:

1. **Ring walk** (no new context): `Tab` from the entry focus, snapshotting after each press, until a
   selector repeats or `maxTabRing`; edges recorded with `Key = 'Tab'`. Then `Shift+Tab` and compare
   with the reverse of the recorded ring; a mismatch is kept for the finding explanation rather than
   mutating the graph.
2. **Probes** (fresh context each): for every focus position × `{Enter, Space, Escape}` in
   `task.keys`, replay the known shortest prefix, **assert the replay landed**, press the probe key,
   take the signature, and enqueue the new macro if unseen. BFS order guarantees the discovered set
   is a function of the page and the bounds, not of scheduling.

`NodeId` is `${MacroId}#${focusIndex}`, where `focusIndex` is the position in the macro's recorded
selector order — the index must never be re-derived from a live page after the walk.

## Components and Interfaces

Recorder — Node side (`packages/explorer/src/recorder/index.ts` on `origin/wp/wp2-recorder`, G-11):

```ts
const KEY_PRESS: Record<Key, string> = { Tab: 'Tab', 'Shift+Tab': 'Shift+Tab', Enter: 'Enter', Space: ' ', Escape: 'Escape' };

export async function installRecorder(page: Page): Promise<void>;
export async function stabilize(page: Page): Promise<void>;
export async function snapshotFocus(page: Page): Promise<FocusSnapshot>;
export async function pressKey(page: Page, key: Key): Promise<FocusSnapshot>;
export async function domSignature(page: Page): Promise<DomSignature>;
export async function visibleText(page: Page): Promise<string>;
export async function focusLog(page: Page): Promise<string[]>;
```

`installRecorder` uses `page.addInitScript` (fires on the next document) **and** `page.evaluate`, so
`page.setContent()` — which replaces the document but keeps `window` — still has a live listener.

Recorder — browser side (`page-runtime.ts`), one function shipped as source so the selectors cannot
drift from the snapshot code:

```ts
type PageCommand =
  | { kind: 'install' } | { kind: 'snapshot' } | { kind: 'signature' } | { kind: 'text' } | { kind: 'log' };
type PageResult =
  | { kind: 'installed' } | { kind: 'snapshot'; focus: FocusSnapshot } | { kind: 'signature'; signature: DomSignature }
  | { kind: 'text'; text: string } | { kind: 'log'; log: string[] };

export function pageRuntime(cmd: PageCommand): PageResult;
```

Selector ladder inside `selectorFor`: `#id` → `[data-testid="…"]` → `role=…[name="…"]` (uniqueness
counted by hand; Playwright role selectors are not queryable in-page) → structural `nth-of-type`
path. `accName` order: `aria-labelledby` → `aria-label` → associated `<label>`/`alt`/`title` → own
text. `hasVisibleFocus` = `:focus-visible` **and** (`outline-style ≠ none`, `outline-width > 0`,
non-transparent colour) or a box-shadow with any non-transparent, non-zero shape.

Explorer (`packages/explorer/src/explore.ts`, `reset.ts`, `writeTrace.ts` on `origin/codex/explorer`,
G-20):

```ts
export class ExplorationTimeout extends Error {}

export async function withFreshPage<T>(
  browser: Browser,
  url: string,
  deadline: number,
  run: (page: Page) => Promise<T>,
): Promise<T>;

export async function explore(browser: Browser, task: TaskSpec): Promise<Trace>;

export async function writeTrace(trace: Trace, path: string): Promise<void>;
```

`withFreshPage` creates one `BrowserContext` with fixed options
(`viewport 1280×720`, `deviceScaleFactor: 1`, `locale 'en-US'`, `timezoneId 'UTC'`,
`reducedMotion 'no-preference'`), installs the recorder before `goto`, and arms one timer that closes
the context at `deadline` — closing is what interrupts pending navigation and animation frames, so a
timeout cannot hang. `explore` owns the browser lifetime question only through its caller; the CLI
closes it.

## Data Models

The model is `packages/core/src/types.ts` (`Trace`, `TaskSpec`, `FocusSnapshot`, `DomSignature`,
`Edge`, `ExploreBounds`) mirrored by `packages/core/schema/trace.v1.json`. Do not restate fields
here; import the types. Explorer-local, non-serialised shapes:

```ts
interface MacroState {
  id: MacroId;
  depth: number;               // macro hops from start, for maxDepth
  selectors: string[];         // focus selectors in NodeId index order
  indexBySelector: Map<string, number>;
  nodeIds: NodeId[];
  walked: boolean;
  queued: boolean;
  probed: Set<string>;         // `${NodeId}:${Key}` already attempted
}
interface Located { macro: MacroId; node: NodeId }
interface ReverseMismatch { macro: MacroId; from: NodeId; expected: NodeId; actual: NodeId }
```

`Trace.steps[].i` is 1-based, and `steps` is one continuous representative replay from the start
state (a trap's entry, its lap and the Escape; a completion's full key path), not the union of
exploration branches: the UI must be able to follow it like a recording. A step whose landing node the
explorer never registered ends the list rather than inventing a node. `stats` counts what actually
happened: `macroStates`, `nodes`, `presses` (every real key press, including probe replays and the
representative run), `ms`, `truncated`.

## Correctness Properties

Each is a fast-check property over generated fixtures/tasks (≥ 200 runs where it is not a browser
test, in which case the fixture set is enumerated exhaustively).

**Property 1 — Traces are deterministic.** For all tasks and fixtures, two `explore` runs on the same
build produce deep-equal `nodes`, `macros`, `edges` and `findings`; only `recordedAt` and the timing
numbers in `stats` differ. (AT4; five runs in CI.)

**Property 2 — Bounds are respected.** For all tasks: `macroStates ≤ maxMacroStates`,
`nodes per macro ≤ maxTabRing`, `steps of any path ≤ maxDepth` macro hops, run wall clock ≤
`timeoutMs + one closed-context grace`, and `truncated` is true, and only true, when a bound actually
stopped the search.

**Property 3 — Every edge is observed.** For all traces: each edge's `from` and `to` exist in
`nodes`, both share the `MacroId` prefix rule (`NodeId.split('#')[0] === node.macro`), and the edge
corresponds to a recorded press — a ring-walk step, or a probe whose replay was verified. No edge is
inferred from DOM structure.

**Property 4 — A failed replay never invents an edge.** For all probes where the replay lands on a
different node than the source, no edge is added for that press and `stats.truncated` is true.

**Property 5 — The Shift+Tab ring reverses the Tab ring.** For all fully walked macros: pressing
`Shift+Tab` from `e` reaches the node that `Tab`s into `e`, unless the macro hit `maxTabRing` or a
mismatch was recorded. A mismatch is checked two ways — the explorer's own suite fails on one, and a
reader can re-derive it from the recorded `Shift+Tab` edges — and it is reported to the user by
appending a sentence to a finding's `explanation`, the only free-text field in the frozen `Trace`.
There is deliberately no mismatch field: `trace.v1.json` has `additionalProperties: false`, so a
contract change would be needed and is not worth it for a diagnostic.

**Property 6 — Snapshots are stable and resolvable.** For all fixture focus positions: two
snapshots of the same element are equal in `selector`, `role`, `name`, `tag` and `inDialog`, and the
selector resolves to exactly the focused element in a fresh context.

**Property 7 — A signature tracks state, not focus.** For all fixtures: moving focus within an
unchanged focusable set leaves `DomSignature` equal; opening a modal, expanding a control or changing
the focusable set changes it; the same content loaded twice produces the same signature.

**Property 8 — `inDialog` is the real container.** For all fixtures: while a dialog is open every
snapshot of a control inside it has `inDialog` equal to its accessible name; after `Escape` closes it,
focus is back on the opener and `inDialog` is `null`; a `<body>` snapshot always has `inDialog: null`
(issue #15 keeps the no-vote rule in core).

**Property 9 — Every written trace validates.** For all traces written by `writeTrace`, `ajv` against
`packages/core/schema/trace.v1.json` passes, `steps[].i` runs 1..n, and `schema`/`engine`/`browser`
are the fixed literals plus the runtime Chromium version.

**Property 10 — A completion replay actually completes.** For every fixture whose goal becomes true
without a change of `DomSignature` (Haunted Settings' "Settings saved" is the case that matters:
focus stays on Save, no dialog, no expansion, same focusable set): re-pressing the stored
`completed.replay` in a fresh context satisfies the predicate. The explorer guarantees this by
appending the completing press, because `DomSignature` has no visible-text component — the node alone
cannot tell the state before the press from the state after it. A fixture test covers it; it cannot be
generated, because it is a fact about the page rather than about the graph.

**Property 11 - The exported test has the right polarity (AT5).** For the Cursed Checkout trace
recorded with default bounds, the spec from `generateSpec(trace)` exports at least one Escape
`trap:` test, and against `/cursed-checkout/` every one of them fails AT its keyboard-exit
postcondition: the `await expect(dialog).toBeHidden();` line that codegen emits right after
`page.keyboard.press('Escape')`. Each result has status `failed` (not `timedOut` or
`interrupted`), exactly one error, located in the generated spec on that line (read from the
Playwright JSON report's error `location`), and no failing step other than `toBeHidden`. A failure
anywhere else (the opener `toBeFocused`, the `toBeVisible` premise, `page.goto`, a browser
error) does not count as red, and no other test may fail. Against `/cursed-checkout/?fixed=1` the
same file has zero failing or skipped tests, with at least one run.
(`test/acceptance/at5-codegen-polarity.test.ts`, Requirement 11.)

**Property 12 - A tightened bound truncates and withholds the trap.** For each of
`maxMacroStates`, `maxDepth` and `maxTabRing`, a run of Cursed Checkout with that bound tightened
returns `stats.truncated === true`, no `trap` finding and a schema-valid trace, while the default
bounds return `truncated === false`. (`test/acceptance/bounds.test.ts`, Requirement 12.1, 12.5,
12.7.)

**Property 13 - Counts respect the bound that was tightened.** `stats.macroStates ≤ maxMacroStates`
and `|macros| ≤ maxMacroStates`; every macro is within `maxDepth` macro hops of the trace's initial node, measured by a 0-1 BFS
over focus NODE ids along the trace's edges (cost 0 when both ends share a macro, 1 when the edge
changes macro), taking per macro the minimum over its actually reachable nodes. The search runs on
nodes, not macros, so a route cannot arrive at one control and leave by another control of the same
macro that was never reached; each macro holds `≤ maxTabRing` nodes and
distinct focus selectors. The start macro is computed independently by opening a fresh page with
`withFreshPage` and hashing its `domSignature`, so the check does not trust the trace to name its own
start; the initial node is that macro's index 0 (`<body>`), the first observation the explorer
registers. (Requirement 12.2-12.4.) Note that the "nodes per macro" form of Property 2 holds only while
the goal is false: a goal-true focus position on the same selector is a second node, which is why
the explorer caps distinct selectors and the test checks both on a task whose goal is never reached.

**Property 14 - A deadline returns a truncated trace, not an error.** When the clock passes
`timeoutMs` after the start state is recorded, `explore` resolves with `truncated: true`, no `trap`,
no steps and a schema-valid trace. The test drives it by spying on `performance.now` and adding
`timeoutMs + 1` ms when the third `BrowserContext` is requested (initial state, Tab ring, then
Shift+Tab ring are strictly sequential, so the third context is always the reverse walk). A real
small `timeoutMs` is not used: whether 50 ms elapses before or after the initial state depends on
machine speed, and a deadline before the initial state makes `explore` throw `ExplorationTimeout`
because there is no start node to build a trace on. (Requirement 12.6.)

## Error Handling

- `ExplorationTimeout` is a distinct type carrying the original cause; the CLI maps it to exit code 1
  with the truncated trace intact, never to exit 2.
- Document swaps surface from `page.evaluate` as "Execution context was destroyed" / "Cannot find
  context with specified id" / "frame was detached". That one family is retried (≤ 4 attempts) after
  `waitForLoadState('domcontentloaded')`; every other error propagates unchanged, with the key or
  selector in the message.
- A press that itself navigates may throw; it was still delivered, so the recorder settles the new
  document instead of pressing twice (a second `Enter` on a link would navigate twice). `Shift` is
  released defensively in that path.
- No `console` in the package, no sleeps, no `waitForTimeout`. A closed browser is an error, not a
  truncated trace.

## Testing Strategy

1. **Recorder unit/browser tests** (`src/recorder/recorder.test.ts`, `wp2-recorder`): `page.setContent`
   fixtures in Chromium — 10 `Tab` → 10 snapshots with resolvable selectors; a modal opens, signature
   changes, `Escape` returns focus to the opener; `:focus-visible` true with an outline and false with
   `outline: none`.
2. **Explorer tests** (`src/explore.test.ts`, G-20): the three fixtures plus synthetic pages with a
   runaway Tab ring and a modal loop, asserting Properties 1–5 and that a bound is what sets
   `truncated`.
3. **Schema test**: every produced trace through `ajv` + `trace.v1.json` (Property 9), and
   `pnpm check:schema` over `traces/**` in CI.
4. **Determinism in CI** (G-23): record each golden trace five times, diff the four stable sections,
   commit `traces/golden/*.trace.json` from a workflow — never by hand.
5. **Review gate**: a fixed sleep, a synthesised `KeyboardEvent`, or a `focus()` used to reach a node
   is a rejection, and `grep -rn "waitForTimeout\|setTimeout(.*[0-9]\{3,\}" packages/explorer apps/*/e2e`
   stays empty.
