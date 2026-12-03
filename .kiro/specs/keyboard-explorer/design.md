# Design Document

## Overview

`packages/explorer` has two halves that meet at a `Page`:

- **recorder** (`src/recorder/**`) — a function shipped into the page (`page-runtime.ts`) that owns
  selectors, accessible names, the tabbable set, `:focus-visible` evaluation and the FNV-1a hash; and
  a Node-side wrapper (`index.ts`) that installs it, presses keys, stabilises and snapshots.
- **explorer** (`explore.ts`, `reset.ts`, `writeTrace.ts`) — the two-level bounded search that turns
  presses into a `Trace`, and the dependency-free writer.

- **codegen** (`src/codegen/index.ts`, G-21, `wp5-cli`) — a pure function from a `Trace` to the text of
  a `@playwright/test` file.
- **CLI** (`packages/cli/src/**`, G-21) — `tabquest explore | replay | codegen` around `explore`,
  `writeTrace` and `generateSpec`; the only code that prints.

Split of ownership: `recorder/**` is `wp2-recorder` (G-11), `explore.ts`/`reset.ts`/`writeTrace.ts`
are `hades-codex` (G-20), `codegen/**` and `packages/cli/**` are `wp5-cli` (G-21). All of it is merged
into `dev`. `src/index.ts` re-exports `./recorder/index.js` (`installRecorder`, `stabilize`,
`snapshotFocus`, `pressKey`, `domSignature`, `visibleText`, `focusLog`), `generateSpec`,
`specFileName`, `explore` and `writeTrace`. `ExplorationTimeout` and `withFreshPage` are not
exported from the package.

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

Two levels, in this order for every dequeued macro state (`explore.ts` main loop):

1. **Ring walk**, each walk in its own fresh context: replay the shortest known prefix to the entry
   node and **assert it landed** (a miss sets `truncated`). `walkRing` presses `Tab` until a focus
   position repeats, the macro changes (the new macro is enqueued) or `maxTabRing` is spent (then
   `truncated`). `walkReverse` does the same with `Shift+Tab` from the same entry and compares each
   landing with the first Tab edge into the current node; a difference is kept as a `ReverseMismatch`
   and appended to the `explanation` of the trap or loop finding that contains it, never to the graph.
2. **Probes**: for every focus position of the macro (the list can grow while iterating) and every
   `Enter`/`Space`/`Escape` in `task.keys`, `probeKey` opens a fresh context, replays the prefix,
   asserts the replay landed, presses the key and returns the observation. The up to three probes of
   one source node run concurrently with `Promise.allSettled`; results are applied in `task.keys` order
   so completion order cannot change node IDs, the queue or replay tie-breaks. A non-timeout rejection
   is rethrown. A newly seen macro is enqueued (FIFO), so the discovered set is a function of the page
   and the bounds, not of scheduling.

`NodeId` is `${MacroId}#${focusIndex}`. `focusIndex` is the size of the macro's `indexByFocus` map at
the moment the position is first seen, keyed by `JSON.stringify([focus.selector, goalReached])`. A
selector that is first seen with the goal false and later with the goal true therefore gets two
indexes: that is how an inline goal (Haunted Settings' "Settings saved") becomes a node the graph can
route to. The index must never be re-derived from a live page after the walk.

After the queue drains (or a bound stops it) `explore` classifies with `core.classify`, then adjusts
the result (`explore.ts`): it drops a `trap` whose nodes are all `iframe` focus positions, adds an
inconclusive `focus-lost` disclosure when a walk stopped at an iframe or shadow-root boundary
(`focusBoundary`, #109; that walk also sets `truncated`), replaces
core's `focus-lost` with only the same-document moves (`sameDocumentFocusLoss`), and folds one dialog
ring that appears in several macro states into one finding (`dedupeDialogRings`, which also attaches
the reverse-ring mismatch text). Finally `recordSteps` replays one representative path in a last fresh
context.

## Components and Interfaces

Recorder — Node side (`packages/explorer/src/recorder/index.ts`, G-11):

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

`PageResult` for `install` is `{ kind: 'install' }` (not `'installed'`).

Selector ladder inside `selectorFor`: `#id` → `[data-testid="…"]` → `role=…[name="…"]` (uniqueness
counted by hand from a per-snapshot role+name index; Playwright role selectors are not queryable
in-page) → structural `nth-of-type` path from `body`. `accName` order: `aria-labelledby` →
`aria-label` → `<label>` (for/wrapping) → `alt`/`title`/`placeholder` → own text. `hasVisibleFocus` =
`:focus-visible` **and** (`outline-style ≠ none`, `outline-width > 0`, colour alpha > 0) or a
box-shadow with a non-zero px length and a non-transparent colour. `tabbables()` sorts positive
`tabindex` ascending before native and `tabindex="0"` controls and skips `inert`, disabled, negative
`tabindex`, hidden and non-tab-stop radios; the hash covers that order.

Explorer (`packages/explorer/src/explore.ts`, `reset.ts`, `writeTrace.ts`, G-20):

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
`reducedMotion 'no-preference'`), installs the recorder before `goto` (`waitUntil: 'load'`,
`timeout: 0`, so only the deadline bounds navigation), stabilises, runs the callback, and arms one
timer that closes the context at `deadline` — closing is what interrupts pending navigation and
animation frames, so a timeout cannot hang. An error raised after the timer fired is rethrown as
`ExplorationTimeout` with the original as `cause`. `explore` never closes the browser; the CLI engine
(`packages/cli/src/engine.ts`) launches Chromium, calls `explore`, and closes the browser in `finally`.
`explore` catches `ExplorationTimeout` from the main loop and from `recordSteps` (returning a truncated
trace); only the initial-state read is outside that `try`, so a timeout there propagates.

Codegen (`packages/explorer/src/codegen/index.ts`):

```ts
export function specFileName(taskId: string): string;
export function generateSpec(trace: Trace): string;
```

CLI (`packages/cli/src/`): `runCli(argv, context)` in `cli.ts` parses options and dispatches to
`exploreCommand`, `replayCommand`, `codegenCommand` in `commands.ts`; `Engine`
(`explore(task, {headed})`, `writeTrace`) in `engine.ts` is injected so tests run without a browser;
`traces.ts` holds `readTask`, `readTrace`, `exitCodeFor` and `UsageError`; `url.ts` holds
`resolveTaskUrl` and `baseUrlFrom`; `diff.ts` compares two traces. Only `bin.ts` writes to
`process.stdout`/`process.stderr`.

`replayCommand` folds each trace into three booleans: `differs` (from `diffTraces`), `blocking` (the
fresh run has a `trap` or `blocked` finding) and `inconclusive` (`exitCodeFor(fresh) === 3`). Default
exit: `1` if `blocking` or (`--fail-on-diff` and `differs`), else `3` if `inconclusive`, else `0`.
`--diff-only` (Requirement 14.3) swaps in a second rule that drops `blocking`: `1` if `differs`, else `3`
if `inconclusive`, else `0`. It exists because a golden trace of a deliberately cursed fixture always has
a fresh trap, so the default rule can never go green on it; the `fixture-replay` hook needs "did the
recording drift" without "is the page still cursed". Findings stay in the compared trace, so a finding that appears, disappears or changes still makes the trace differ and exits 1; only a finding that is unchanged from the recording stops mattering.
The flag is registered in `COMMAND_OPTIONS`, which `scripts/check-hooks.mjs` reads, so a hook cannot
name a flag the CLI does not accept.

## Data Models

The model is `packages/core/src/types.ts` (`Trace`, `TaskSpec`, `FocusSnapshot`, `DomSignature`,
`Edge`, `ExploreBounds`) mirrored by `packages/core/schema/trace.v1.json`. Do not restate fields
here; import the types. Explorer-local, non-serialised shapes:

```ts
interface MacroState {
  id: MacroId;
  depth: number;               // macro hops from start, for maxDepth
  selectors: Set<string>;      // distinct focus selectors, capped by maxTabRing
  indexByFocus: Map<string, number>; // JSON.stringify([selector, goal]) → focusIndex
  nodeIds: NodeId[];
  walked: boolean;
  queued: boolean;
}
interface Located { macro: MacroId; node: NodeId }
interface Observation { signature: DomSignature; focus: FocusSnapshot; goal: boolean; key: string; timeOrigin: number }
interface ReverseMismatch { from: NodeId; expected: NodeId; actual: NodeId }
```

`timeOrigin` (`performance.timeOrigin`) tells a same-document move from a navigation without entering
the trace or a node identity. There is no per-macro `probed` set: duplicate probes are prevented by the
`walked` flag, so each macro is walked and probed once.

`Trace.steps[].i` is 1-based, and `steps` is one continuous representative replay from the start
state, not the union of exploration branches: the UI must be able to follow it like a recording. The
path is the `completed` replay; else a trap's replay plus one Tab lap plus `Escape` (when allowed);
else an intentional loop's replay plus `Escape`; else a blocked finding's replay (empty). A step whose
landing node the explorer never registered ends the list rather than inventing a node, and each step
carries `t` (ms since the replay began). `stats` counts what actually happened: `macroStates`, `nodes`,
`presses` (every real key press, including probe replays and the representative run), `ms`, `truncated`.

## Correctness Properties

Each is a statement about the shipped behaviour. Properties 1–17 are **not** fast-check properties:
they are covered by example-based Chromium tests, the AT1–AT4 acceptance suite and the CI scripts
named under each one. A property marked "not covered" has no test today. Property 18 is the first
fast-check property in `packages/explorer`. `fast-check` is a dev dependency of the package since
G-63; `ajv` is not.

**Property 1 — Traces are deterministic.** For all tasks and fixtures, two `explore` runs on the same
build produce equal node ids, edges and findings (kind, nodes, container, replay, explanation); only
`recordedAt`, `stats.ms` and `steps[].t` differ. Covered by
`packages/explorer/test/acceptance/at4-determinism.test.ts` (5 runs each of the three fixture tasks,
each asserted not truncated), `packages/explorer/src/explore.test.ts` ("is reproducible: 5 runs…") and
`packages/explorer/test/acceptance/stable-trace.mjs` (fresh versus committed golden in
`.github/workflows/golden.yml`).

**Property 2 — Bounds are respected.** For all tasks: `macroStates ≤ maxMacroStates`, distinct focus
selectors per macro `≤ maxTabRing`, macro hops `≤ maxDepth`, and `truncated` is true when a bound
refused new state or a replay missed. Wall clock stays near `timeoutMs`: the stalled-reset test asserts
`ms < 2500` for `timeoutMs = 1500` and that no context stays open. Partly covered by
`packages/explorer/src/explore.test.ts` ("returns a partial trace and closes the context when a reset
stalls"); the three count bounds are covered by `test/acceptance/bounds.test.ts` (Properties 15 and 16,
#127).

**Property 3 — Every edge is observed.** For all traces: each edge's `from` and `to` exist in `nodes`,
and the edge corresponds to a recorded press (a ring-walk step or a probe whose replay was verified).
No edge is inferred from DOM structure. Covered for endpoints by `explore.test.ts` ("observes the
swallow-Escape dialog as a trap…"); the "recorded press" half rests on `addEdge` being called only after
`press`.

**Property 4 — A failed replay never invents an edge.** For all ring walks and probes where the replay
lands on a different node than the source, no edge is added for that press and `stats.truncated` is
true. Not covered by a test; enforced by `existingNode(...) !== source` guards in `walkRing`,
`walkReverse` and `probeKey`.

**Property 5 — The Shift+Tab ring reverses the Tab ring, or the finding says it does not.** For all
fully walked macros: pressing `Shift+Tab` from `e` reaches the node that `Tab`s into `e`; a difference
is appended to the `explanation` of the `trap` or `intentional-loop` finding whose ring contains `e`
(`Reverse-ring mismatch: …`). There is deliberately no mismatch field: `trace.v1.json` has
`additionalProperties: false`. The explorer's suite does **not** fail on a mismatch; it asserts the
disclosure. Covered by `explore.test.ts` ("discloses a one-way Tab ring inside the existing trap
finding", "reports one escapable loop…"). A mismatch in a ring that is neither trap nor loop is
dropped silently (see Open questions).

**Property 6 — Snapshots are stable and resolvable.** For all fixture focus positions: two snapshots
of the same element are equal, and the selector is built from `#id`, `[data-testid]`, a unique role and
name, or a structural path. Covered by `recorder.test.ts` ("gives identical snapshots, signatures and
logs…", `selector fallbacks`); resolving each selector back to the element in a fresh context is not
asserted.

**Property 7 — A signature tracks state, not focus.** For all fixtures: opening a modal, expanding a
control or changing the tabbable set or tab order changes the signature, and the same content loaded
twice gives the same signature. Covered by `recorder.test.ts` (`domSignature` block). "Focus moves
within an unchanged set leave the signature equal" is not asserted directly.

**Property 8 — `inDialog` is the real container.** For all fixtures: a control inside an open
`<dialog>` or `[role=dialog][aria-modal=true]` has `inDialog` equal to the container's accessible name,
the dialog element itself counts when it holds focus, and a `<body>` snapshot has `inDialog: null`.
Covered by `recorder.test.ts` (`inDialog`, `isBody`). "After `Escape` closes it focus is back on the
opener" is not covered by an explorer test.

**Property 9 — Every written trace validates.** For all traces recorded in CI, `pnpm check:schema`
(`scripts/validate-traces.mjs`, ajv against `packages/core/schema/trace.v1.json`) passes before
publishing, `steps[].i` runs 1..n, and `schema`/`engine` are the literals `'tabquest.trace/v1'` and
`'playwright'`. Covered by `.github/workflows/golden.yml`; `writeTrace` itself does not validate, and
no explorer unit test runs ajv.

**Property 10 — A completion replay actually completes.** For every fixture whose goal becomes true
without a change of `DomSignature` (Haunted Settings' "Settings saved": focus stays on Save, no dialog,
no expansion, same tabbable set): re-pressing the stored `completed.replay` in a fresh context
satisfies the predicate. The explorer guarantees this because the position key is
`[selector, goalReached]`, so the post-press state is a distinct node and the shortest replay to it
includes the completing press. Covered by `explore.test.ts` ("records an inline goal…") and
`test/acceptance/at2-haunted-settings.test.ts`, `at3-fixed-completed.test.ts`.

**Property 11 — Truncation is never a verdict.** For all runs with `stats.truncated`, the trace holds
no `trap` and no `blocked` finding (the explorer passes `truncated` to `core.classify`). Covered in
core by `packages/core/src/core.test.ts` and `packages/core/src/pbt.test.ts`. At explorer level,
`test/acceptance/bounds.test.ts` asserts the `trap` half on every truncated run (#127); no explorer test
asserts the `blocked` half (task 10.5).

**Property 12 — An iframe boundary never yields a trap.** For all traces: no `trap` finding consists
only of `iframe` focus positions, and a walk that stops at an iframe or shadow-root boundary leaves
`stats.truncated` true with one `focus-lost` disclosure on the boundary node. Covered by
`explore.test.ts` ("stops at an iframe boundary without calling it a keyboard trap", "reports
shadow-blur as inconclusive at the shadow-root boundary").

**Property 13 — Focus loss needs a focused control and an unchanged document.** For all traces: every
node of the ordinary focus-loss finding (the one `sameDocumentFocusLoss` derives from core's
`focus-lost`) was reached by a same-document press from a non-body focus position; a navigation
(changed `timeOrigin`) that lands on `<body>` is not focus loss. The inconclusive `focus-lost`
disclosures ("Exploration is inconclusive", Requirement 11.6; "Exploration stopped at an iframe
boundary" or "... shadow-root boundary", Requirement 11.8 and Property 12) are outside this
property: the boundary disclosure sits on an iframe or shadow host after a `Tab` self-edge. Covered by `explore.test.ts` ("reports
one escapable loop and keeps same-page focus loss separate from navigation", "keeps focus loss when a
same-document route change moves focus to the body").

**Property 14 - The exported test has the right polarity (AT5).** For the Cursed Checkout trace
recorded with default bounds, the spec from `generateSpec(trace)` exports at least one Escape
`trap:` test, and against `/cursed-checkout/` every one of them fails AT its keyboard-exit
postcondition: the `await expect(dialog).toBeHidden();` line that codegen emits right after
`page.keyboard.press('Escape')`. Each result has status `failed` (not `timedOut` or
`interrupted`), exactly one error, located in the generated spec on that line (read from the
Playwright JSON report's error `location`), and no failing step other than `toBeHidden`. A failure
anywhere else (the opener `toBeFocused`, the `toBeVisible` premise, `page.goto`, a browser
error) does not count as red, and no other test may fail. Against `/cursed-checkout/?fixed=1` the
same file has zero failing or skipped tests, with at least one run.
(`test/acceptance/at5-codegen-polarity.test.ts`, Requirement 16.)

**Property 15 - A tightened bound truncates and withholds the trap.** For each of
`maxMacroStates`, `maxDepth` and `maxTabRing`, a run of Cursed Checkout with that bound tightened
returns `stats.truncated === true`, no `trap` finding and a schema-valid trace, while the default
bounds return `truncated === false`. (`test/acceptance/bounds.test.ts`, Requirement 17.1, 17.5,
17.7.)

**Property 16 - Counts respect the bound that was tightened.** `stats.macroStates ≤ maxMacroStates`
and `|macros| ≤ maxMacroStates`; every macro is within `maxDepth` macro hops of the trace's initial node, measured by a 0-1 BFS
over focus NODE ids along the trace's edges (cost 0 when both ends share a macro, 1 when the edge
changes macro), taking per macro the minimum over its actually reachable nodes. The search runs on
nodes, not macros, so a route cannot arrive at one control and leave by another control of the same
macro that was never reached; each macro holds `≤ maxTabRing` nodes and
distinct focus selectors. The start macro is computed independently by opening a fresh page with
`withFreshPage` and hashing its `domSignature`, so the check does not trust the trace to name its own
start; the initial node is that macro's index 0 (`<body>`), the first observation the explorer
registers. (Requirement 17.2-17.4.) Note that the "nodes per macro" form of Property 2 holds only while
the goal is false: a goal-true focus position on the same selector is a second node, which is why
the explorer caps distinct selectors and the test checks both on a task whose goal is never reached.

**Property 17 - A deadline returns a truncated trace, not an error.** When the clock passes
`timeoutMs` after the start state is recorded, `explore` resolves with `truncated: true`, no `trap`,
no steps and a schema-valid trace. The test drives it by spying on `performance.now` and adding
`timeoutMs + 1` ms when the third `BrowserContext` is requested (initial state, Tab ring, then
Shift+Tab ring are strictly sequential, so the third context is always the reverse walk). A real
small `timeoutMs` is not used: whether 50 ms elapses before or after the initial state depends on
machine speed, and a deadline before the initial state makes `explore` throw `ExplorationTimeout`
because there is no start node to build a trace on. (Requirement 17.6.)

**Property 18 - Window scroll does not move a captured rect (G-63).** For any scroll-stable
element placed at document position (x, y), that is one whose document position does not change
when the window scrolls, and any two window scroll positions, `snapshotFocus` returns the same
`rect` at both positions, and `rect.x = x`, `rect.y = y`. A Tab walk down a page taller than the
viewport, through normal-flow controls, therefore gives strictly increasing `rect.y` values,
although Chromium scrolls the page on each Tab. Out of scope: viewport-fixed and stuck sticky
elements, and inner scroll containers (Requirement 2.7, backwards-wisp Requirements 9.4 and 9.5). This is the first fast-check property in `packages/explorer`. It runs 200 seeded
cases (`FC_SEED`, default 20261204, as in the web suite) against one real Chromium page, which
avoids starting a page per case. Covered by `packages/explorer/src/recorder/scroll-rects.test.ts`.
backwards-wisp Property 11 is the same statement seen from the detector. (Requirement 2.7.)

## Error Handling

- `ExplorationTimeout` (`reset.ts`) is a distinct type carrying the original cause. `explore` catches it
  during exploration and the representative replay and returns the trace with `truncated: true`; only a
  timeout while reading the initial state propagates. The CLI does not special-case it: any thrown error
  becomes exit code 2 (`runCli` catch). A truncated trace exits 1 if it still has a `trap` or
  `blocked` finding and 3 (INCONCLUSIVE) otherwise, never 0 (`exitCodeFor`, #109).
- Document swaps surface from `page.evaluate` as "Execution context was destroyed" / "Cannot find
  context with specified id" / "frame was detached". That one family is retried (≤ 4 attempts in total)
  after `waitForLoadState('domcontentloaded')`; every other error propagates unchanged.
- A press that itself navigates may throw; it was still delivered, so the recorder settles the new
  document instead of pressing twice (a second `Enter` on a link would navigate twice). `Shift` is
  released defensively in that path.
- No `console` in the package and no `waitForTimeout`. The only `setTimeout` in `packages/explorer/src`
  is the deadline timer in `reset.ts`. A closed browser is an error, not a truncated trace.
- An invalid `urlMatches` pattern throws from `core.evaluate` at the first goal evaluation (the initial
  state), before any key is pressed; `readTask` in the CLI does not pre-validate it.

## Testing Strategy

1. **Recorder browser tests** (`src/recorder/recorder.test.ts`): `page.setContent` fixtures in Chromium
   — ten Tab presses give ten snapshots, identical on a second recording, selector fallbacks, `inDialog`,
   `isBody`, `visibleFocus`, `domSignature` (dialog opens, tab order, radio tab stop, hidden modal),
   `focusLog` re-install, and a real navigation through `page.route`.
2. **Explorer tests** (`src/explore.test.ts`): an in-process HTTP server with synthetic pages — swallow-
   Escape trap, one dialog over two states, escapable loop with navigation, same-document focus loss,
   iframe, inline goal, one-way Tab ring, stalled reset, 5-run reproducibility — plus `writeTrace`.
3. **Acceptance AT1–AT4** (`test/acceptance/*.test.ts`, run by `test/acceptance/run.mjs`, which builds
   and serves the fixtures): the three real fixtures; run in `.github/workflows/golden.yml` before any
   trace is published.
4. **Golden traces** (`.github/workflows/golden.yml`): record each task once with
   `scripts/explore-task.mjs`, then `pnpm check:schema`, `test/acceptance/check-traces.mjs` (AT1–AT3
   verdicts on the exact files) and `test/acceptance/stable-trace.mjs` (fresh versus golden), and commit
   `traces/golden/*.trace.json` from the workflow, never by hand. The five-run determinism check is AT4,
   not repeated recording.
5. **Codegen tests** (`src/codegen/codegen.test.ts`) and **CLI tests** (`packages/cli/src/cli.test.ts`,
   `url.test.ts`) run without a browser through the injected `Engine` and the sample trace.
6. **Review gate**: a fixed sleep, a synthesised `KeyboardEvent`, or a `focus()` used to reach a node
   is a rejection, and `grep -rn "waitForTimeout" packages/explorer` stays empty.
   `apps/fixtures/tests/*.e2e.ts` do not call the explorer; they check the fixtures on their own.

## Drift found (Kiro audit, 2026-12-02)

Audited against `packages/explorer/src/**`, `packages/explorer/test/acceptance/**`,
`packages/cli/src/**`, `tasks/*.task.json`, `packages/core/src/classify.ts` and `GOAL.md` Decisions
(G-52, issue #114, branch `kiro/spec-sync`). No code was changed.

- **Trap wording.** Added the canonical definition to the glossary. The old spec only spoke of "no
  exit". After #108 merged (second pass), the glossary states the recovery-reachability Decision and
  Requirement 11.6-11.7 add the explorer's ambiguity rule and the body-landing hint. The first pass
  described "qualifying exit, not top-level ring, no path to start/top ring/goal", which #108
  retired.
- **Ring walk uses fresh contexts.** The design said the ring walk used no new context. `walkRing` and
  `walkReverse` each call `withFreshPage`, replay the prefix and verify it landed. Fixed design and
  Requirement 4.1/4.2.
- **Probes run concurrently.** The spec said one probe per context in sequence. `probeMacro` runs the
  up-to-three keys of one source node in parallel contexts and applies results in `task.keys` order.
  Fixed Requirement 4.3 and the design.
- **Goal-at-same-focus mechanism.** The spec said the explorer appended the completing key to the
  `completed` replay. The code instead keys positions by `[selector, goalReached]`, so the completing
  state is its own node. Rewrote Requirement 6.4 and Property 10; replaced `MacroState` with the real
  fields (`selectors: Set`, `indexByFocus`, no `probed`).
- **Reverse-ring mismatch.** The spec said a mismatch fails the explorer's own suite and is named in
  a finding's explanation. The code only appends it to `trap` and `intentional-loop` explanations and
  tests assert the disclosure. Fixed Requirement 4.2 and Property 5.
- **Timeout behaviour and CLI.** The design said the CLI maps `ExplorationTimeout` to exit 1. The
  explorer catches it and returns a truncated trace; the CLI exits by findings (0 or 1) and exits 2 for
  any thrown error, including an initial-state timeout. Fixed Error Handling and Requirements 9.2, 14.7.
- **Iframes.** The spec said "no iframes". The explorer retains iframe focus positions (including Tab
  self-edges) and drops a `trap` made only of `iframe` positions. Replaced Requirement 8.4's iframe
  clause; added Requirement 11.3 and Property 12.
- **Focus-lost.** Added the explorer's own rule: only same-document moves from a focused control to
  `<body>`; core's body-after-navigation `focus-lost` is replaced. New Requirement 11.5, Property 13.
  The rule covers only that replacement; the later inconclusive disclosures (11.6, 11.8) are separate.
- **Truncation.** Added Requirement 11.2 and Property 11: truncation never yields `trap` or `blocked`.
  Also noted that a missed replay and any bound refusing new state both set `truncated`.
- **Boundaries and exit 3 (#109, synced by Kiro in G-52 after review).** The explorer stops at an
  iframe or shadow-root boundary, marks the run truncated and adds an inconclusive `focus-lost`
  (Requirement 11.8, Property 12). The CLI exits 3 for a truncated run with no blocking finding
  (Requirements 14.1-14.3, 14.7). The "exits by findings (0 or 1)" note above predates #109.
- **Dialog ring folding.** Added Requirement 11.4 (`dedupeDialogRings`); the spec was silent.
- **Representative steps.** Documented the real path order (completed, trap plus lap plus Escape, loop
  plus Escape, blocked) and the `t` field (Requirement 7.2/7.3).
- **Signature details.** `url` is pathname plus search; hash covers tab order (positive `tabindex`
  first), not document order; `openDialogs` is filtered to rendered elements; `expanded` is not. Fixed
  Requirement 3.
- **Snapshot details.** Added `title`/`placeholder` to the name ladder, alpha above 0 for outlines,
  and the dialog element itself counting as its own `inDialog`. Fixed Requirement 2.
- **Context options.** Added `reducedMotion: 'no-preference'` to Requirement 4.8.
- **Property tests.** The design claimed fast-check properties. The package has none and no `ajv`;
  coverage is example tests plus AT1–AT4 plus CI scripts. Rewrote the Correctness Properties intro and
  marked each property's coverage honestly.
- **Golden recording.** The spec said each golden is recorded five times in CI. `golden.yml` records
  once, gated by AT4's five-run suite and `stable-trace.mjs`. Fixed Testing Strategy.
- **Schema validation.** The spec said the explorer validates its own output with ajv in tests. The
  validation lives in `pnpm check:schema` (`scripts/validate-traces.mjs`). Fixed Requirement 7.7.
- **Branch status.** Removed "on `origin/...` branch" notes; all three halves are merged into `dev`.
- **Added scope.** The spec covered only the explorer. Added Requirements 12 to 15 (acceptance
  verdicts, codegen, CLI, task files) because they ship in the same package family and had no spec.
- **Recorder test scope.** Removed the "Escape returns focus to the opener" claim from the recorder
  test requirement; no such test exists.

## Open questions

1. `packages/explorer/test/acceptance/run.mjs` polls fixture readiness with a 100 ms `setTimeout`. The
   tech and determinism steering forbid sleeps in tests as well as source. Is a readiness poll of an
   external server exempt, or should it use an event-based wait? (Not confirmable from code.)
2. The steering says to sort `openDialogs` and `expanded`. `page-runtime.ts` returns them in document
   order, which is deterministic for a given DOM but not sorted. Intended?
3. A reverse-ring mismatch in a ring that is neither `trap` nor `intentional-loop` is not reported
   anywhere (`attachReverseMismatches` skips other kinds). Is the silent drop intended?
4. Resolved by #108: `core.classify` now explains a trap as "The tested keys offer no route to
   page-level focus or the goal", which matches the recovery-reachability Decision.
5. Resolved by #127: `test/acceptance/at5-codegen-polarity.test.ts` asserts AT5 (Requirement 16,
   Property 14).
6. `writeTrace` does not validate before writing, so a truncated or malformed trace could be written.
   The earlier spec required "never write a trace that fails schema validation". Should that be code or
   remain a CI gate?
7. Resolved by #127: `test/acceptance/bounds.test.ts` drives `maxMacroStates`, `maxDepth`, `maxTabRing`
   and `timeoutMs` to their limits and asserts no `trap` on each truncated run. The `blocked` half stays
   open as task 10.5.
8. The golden workflow commits with `Built-With: claude` while the spec's commit rules say the trailer
   names the tool that wrote the change. Not an explorer behaviour; left for the orchestrator.
