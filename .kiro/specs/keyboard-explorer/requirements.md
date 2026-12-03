# Requirements Document

## Introduction

`packages/explorer` is the only part of TabQuest that touches a browser. It records where keyboard
focus really goes (`src/recorder/**`), explores a task's key space under explicit bounds
(`explore.ts`, `reset.ts`), writes a schema-shaped `Trace` (`writeTrace.ts`) and turns findings into
`@playwright/test` files (`src/codegen/index.ts`). `packages/cli` wraps all of this as
`tabquest explore | replay | codegen`. Its output is evidence: an edge exists only because a real
Playwright key press produced it, and two runs of the same task on the same build must agree (AT4),
or every claim TabQuest makes is unfounded.

Requirements below use `Trace`, `TaskSpec`, `FocusSnapshot`, `DomSignature`, `ExploreBounds` and
`Key` from `packages/core/src/types.ts` (frozen). Canonical form for the graph is
`packages/core/schema/trace.v1.json`. This spec was audited against the shipped code on 2026-12-02
(G-52, issue #114); each requirement names the implementing file and the covering test as paths.
Where no test covers a criterion, the requirement says so.

## Glossary

- **macro state**: one `DomSignature` (URL path and query, open dialogs, expanded controls,
  focusable hash); its `MacroId` is `core.stateHash(signature)`.
- **focus position**: one `NodeId` (`${MacroId}#${focusIndex}`). The explorer keys a position by the
  pair (focus selector, goal reached), so a state where the goal first becomes true while focus has
  not moved is its own position.
- **ring walk**: Tab presses from a macro's entry focus until a focus position repeats, the macro
  changes, or `maxTabRing` is reached.
- **probe**: one `Enter`, `Space` or `Escape` press from a known focus position, executed in a fresh
  context to find the resulting macro state.
- **truncated**: a bound stopped the exploration, or a replay missed its source node, so the trace is
  knowingly incomplete (`stats.truncated`).
- **trap** (canonical, GOAL.md trap Decision merged with #108): a reachable Tab/Shift+Tab ring with an
  observed cycle through at least one control, in an untruncated audit, from which no path of tested
  keys reaches the goal or an observed page-level Tab boundary. A page-level boundary is Tab or
  Shift+Tab from an out-of-modal control onto `<body>`, on any page or SPA view. The first Tab, a
  return to the initial focus and a bare `<body>` landing give no exemption. A qualifying exit
  (`Escape`, or `Enter`/`Space` on a button or link) does not exempt a ring; it only makes a named
  modal ring an `intentional-loop` when it reaches page-level focus or the goal without re-entering
  the ring. Native non-modal dialogs define no modal scope. The classifier is `core.classify`; the
  explorer only feeds it, and decides when ambiguous `<body>` evidence makes the run inconclusive
  (Requirement 11.6).
- **same-document move**: a key press after which `performance.timeOrigin` is unchanged, so the
  document was not replaced.
- **Explorer**: `packages/explorer`. **Recorder**: `packages/explorer/src/recorder/**`.
  **CLI**: `packages/cli`. **Codegen**: `packages/explorer/src/codegen/index.ts`.

## Requirements

### Requirement 1: Record only real keyboard focus

**User Story:** As a reviewer, I want every trace edge to come from a genuine key press, so that the
audit describes a page a keyboard user could actually use.

#### Acceptance Criteria

1. WHEN the Explorer moves focus, THE Recorder SHALL use Playwright's `page.keyboard.press` with
   `'Tab'`, `'Shift+Tab'`, `'Enter'`, `' '` (Space) or `'Escape'`, mapping `Key` to those names in one
   table (`KEY_PRESS`).
2. THE Explorer SHALL reach every focus position by key presses from a fresh page, without
   synthesised `KeyboardEvent`s and without calling `element.focus()`.
3. WHEN a key press triggers a navigation, THE Recorder SHALL treat the destroyed execution context as
   a document swap, settle the new document and continue, and SHALL release `Shift` after a swapped
   `Shift+Tab`.
4. WHEN focus does not move after a press, THE Explorer SHALL record the self-edge rather than
   assuming the press failed.
5. THE Recorder SHALL expose the ordered `focusin` selector log (`focusLog`) so a caller can compare
   what the keys did with what the Explorer recorded.

Implemented in `packages/explorer/src/recorder/index.ts` (`pressKey`, `KEY_PRESS`, `focusLog`).
Covered by `packages/explorer/src/recorder/recorder.test.ts` (ten Tab presses, Space as a real space
key, `focusLog` order, "recovers when the pressed key navigates"). Criterion 2 has no test; it is
enforced by review (`.kiro/steering/explorer-determinism.md`) and by the absence of `dispatchEvent` and
`.focus(` calls in the non-test sources of `packages/explorer/src`. (The HTML fixtures inside
`explore.test.ts` call `.focus()` in their own page scripts to build a trap; that is page code under
test, not the Explorer.)

### Requirement 2: Stable focus snapshots

**User Story:** As the classifier, I want each snapshot to name the focused control the same way on
every run, so that node IDs and findings are reproducible.

#### Acceptance Criteria

1. WHEN `snapshotFocus` runs, THE Recorder SHALL return the focused element's selector, role,
   accessible name, tag, enclosing dialog name, rect, `visibleFocus` and `isBody` as a `FocusSnapshot`.
2. THE Recorder SHALL choose a selector in this order: `#id`, `[data-testid="…"]`, `role=…[name="…"]`
   when exactly one element has that role and name, then an `nth-of-type` path from `body`, and SHALL
   keep a candidate only if it resolves back to exactly the focused element.
3. WHEN the active element is the document body or document element, THE Recorder SHALL return the
   body snapshot with `selector: 'body'`, `tag: 'body'`, `name: ''`, `isBody: true`, `role: null`,
   `rect: null`, `visibleFocus: false` and `inDialog: null`.
4. WHEN the focused element is, or sits inside, a `dialog[open]` or `[role=dialog][aria-modal=true]`,
   THE Recorder SHALL set `inDialog` to that container's accessible name, and `null` otherwise.
5. THE Recorder SHALL set `visibleFocus` only when the element matches `:focus-visible` and paints an
   indicator: an outline whose style is not `none`, width is above 0 and alpha is above 0, or a
   box-shadow with a non-zero length and a non-transparent colour.
6. THE Recorder SHALL derive the accessible name from `aria-labelledby`, then `aria-label`, then an
   associated `<label>`, then `alt`, `title` or `placeholder`, then the element's own text, and SHALL
   derive the role from the `role` attribute, then a fixed tag/type map, without a library.
7. THE Recorder SHALL report `rect` in document coordinates: `x` and `y` are the element's
   `getBoundingClientRect()` position plus `window.scrollX` and `window.scrollY`, rounded to whole
   pixels, so a scroll-stable element (one whose document position does not change when the
   window scrolls) has the same `rect` at every window scroll position. `w` and `h` are the
   rounded width and height. (G-63, #103: viewport coordinates let a scroll between two captures
   make a forward Tab look backwards. Not compensated: scrolling inside an inner container, and
   viewport-fixed or stuck sticky elements, whose document position moves with the window scroll;
   see backwards-wisp Requirements 9.4 and 9.5.)

Implemented in `packages/explorer/src/recorder/page-runtime.ts` (`selectorFor`, `accName`, `roleOf`,
`hasVisibleFocus`, `snapshot`). Covered by `packages/explorer/src/recorder/recorder.test.ts`
(`selector fallbacks`, `inDialog`, `isBody`, `visibleFocus`, `role`). Criterion 7 is covered by
`packages/explorer/src/recorder/scroll-rects.test.ts` (Property 18). Criterion 2's "resolves to
exactly the focused element" is checked by selector-string equality in those tests, not by a query
against the live page.

### Requirement 3: DOM signatures

**User Story:** As the Explorer, I want one signature per visible state, so that a modal opening is a
new room and a repaint is not.

#### Acceptance Criteria

1. WHEN `domSignature` runs, THE Recorder SHALL return `url` as pathname plus search (no origin, no
   hash), `openDialogs` as the accessible names of rendered `dialog[open]` and
   `[role=dialog][aria-modal=true]` elements, `expanded` as the names of `[aria-expanded=true]`
   elements, and `focusableHash` as an eight-digit lowercase hex FNV-1a hash.
2. WHEN the set or tab order of tabbable controls changes, THE focusable hash SHALL change.
3. WHILE only the focused element changes within one tabbable set, THE signature SHALL stay equal,
   because a focus position is a node inside the macro, not a new macro.
4. THE Recorder SHALL hash the selectors of the rendered tabbable elements in tab order (positive
   `tabindex` ascending first, then native and `tabindex="0"` controls in source order), skipping
   `inert`, disabled, `tabindex<0`, hidden, and non-tab-stop radio buttons, with no timing or identity
   input.
5. THE Recorder SHALL return `openDialogs` and `expanded` in document order.

Implemented in `packages/explorer/src/recorder/page-runtime.ts` (`signature`, `tabbables`, `fnv1a`).
Covered by `packages/explorer/src/recorder/recorder.test.ts` (`domSignature` describe block: dialog
opens, expanded names, pathname plus search, eight hex digits, tab-order hash, radio tab stop, hidden
modal). Criterion 3 has no dedicated assertion; it follows from `focus` not being an input to
`signature()`.

### Requirement 4: Two-level, bounded exploration

**User Story:** As the demo operator, I want exploration that finishes inside 90 seconds and admits
its limits, so that a partial run is never shown as a verdict.

#### Acceptance Criteria

1. WHEN exploring a macro state, THE Explorer SHALL open a fresh context, replay the shortest known
   key prefix to the entry focus, confirm the replay landed on the entry node, then press `Tab` until a
   focus position repeats, the macro changes, or `maxTabRing` presses are spent, recording one edge
   per press and marking the trace truncated when `maxTabRing` is hit without a repeat.
2. WHEN the Tab ring is walked and `Shift+Tab` is in `task.keys`, THE Explorer SHALL walk `Shift+Tab`
   from the same entry focus in its own fresh context, record those presses as `Shift+Tab` edges and
   compare each landing with the node that the Tab ring predicts, and SHALL append
   `Reverse-ring mismatch: …` to the `explanation` of each `trap` or `intentional-loop` finding whose
   ring contains the mismatching node.
3. WHEN probing `Enter`, `Space` or `Escape` from a focus position, THE Explorer SHALL open one fresh
   context per key, replay the known shortest key prefix, confirm the replay landed on the source node,
   and only then press the probe key; the three probes of one source node run concurrently and their
   results are applied in `task.keys` order.
4. IF a replay misses its source node, THEN THE Explorer SHALL set `stats.truncated` and SHALL NOT
   add an edge for that press.
5. WHEN a ring walk or probe yields an unseen macro state within the bounds, THE Explorer SHALL
   enqueue it, and SHALL process the queue in first-in first-out order.
6. THE Explorer SHALL respect `maxMacroStates` (discovered macro states including the start state),
   `maxTabRing` (presses per ring walk and distinct focus selectors stored per macro), `maxDepth`
   (macro-to-macro transitions on the shortest path; ring presses inside a macro do not count) and
   `timeoutMs` (whole run, wall clock), and SHALL set `stats.truncated` and discard the observation
   when any of them refuses new state.
7. WHEN the deadline passes during exploration, THE Explorer SHALL close the open context, stop
   exploring and return the trace collected so far with `stats.truncated: true`.
8. THE Explorer SHALL open every context with the same options: viewport 1280×720, device scale
   factor 1, locale `en-US`, timezone `UTC`, reduced motion `no-preference`.
9. WHEN `task.keys` omits a key, THE Explorer SHALL NOT press that key during ring walks, probes or the
   representative replay.

Implemented in `packages/explorer/src/explore.ts` (`walkRing`, `walkReverse`, `probeMacro`, `locate`,
`outOfTime`) and `packages/explorer/src/reset.ts` (`withFreshPage`, `CONTEXT_OPTIONS`). Covered by
`packages/explorer/src/explore.test.ts` ("returns a partial trace and closes the context when a reset
stalls", "discloses a one-way Tab ring inside the existing trap finding", "reports one escapable loop")
and `packages/explorer/test/acceptance/at1-cursed-trap.test.ts` (not truncated, at most 90 000 ms).
`packages/explorer/test/acceptance/bounds.test.ts` drives `maxMacroStates`, `maxDepth` and `maxTabRing`
to their limit (Requirement 17, #127). The discarded observation of criterion 6 is asserted
directly only for `maxTabRing` ("maxTabRing: 3 - the refused ring observation leaves no node and its
press leaves no transition" in `bounds.test.ts`); for `maxMacroStates` and `maxDepth` it is still
open (task 4.4). No test asserts criterion 9 or the fixed context options directly.

### Requirement 5: Waiting without sleeps

**User Story:** As a reviewer, I want synchronisation on real browser signals, so that the suite is
neither flaky nor slow.

#### Acceptance Criteria

1. WHEN a key press has been dispatched, THE Recorder SHALL wait for two `requestAnimationFrame`
   callbacks before snapshotting focus.
2. THE Explorer and Recorder source and their `*.test.ts` files SHALL NOT contain `waitForTimeout` or
   a `setTimeout` used as a delay for synchronisation; the single deadline timer in `reset.ts` is the
   only `setTimeout` in `packages/explorer/src`.
3. WHEN the document changes under an evaluation, THE Recorder SHALL wait for `domcontentloaded` of
   the new document and take its animation frames there.
4. THE Recorder SHALL retry a document swap at most 4 attempts in total and SHALL propagate every
   other error unchanged.

Implemented in `packages/explorer/src/recorder/index.ts` (`stabilize`, `retryOnDocumentSwap`,
`MAX_DOCUMENT_SWAPS`). Covered by `packages/explorer/src/recorder/recorder.test.ts` ("recovers when
the pressed key navigates…", "still propagates failures that are not document swaps"). Review:
`packages/explorer/test/acceptance/run.mjs` polls the fixture server at 100 ms intervals with
`setTimeout`; see Open questions in `design.md`.

### Requirement 6: Evaluate the task and record goal nodes

**User Story:** As the classifier, I want the goal nodes marked in the trace, so that `completed` is a
fact from the recording, not a re-interpretation.

#### Acceptance Criteria

1. WHEN the Explorer observes a page after any press, and in the initial state before any press, THE
   Explorer SHALL evaluate `task.goal` with `core.evaluate` against the full page URL, the visible text
   and the focus snapshot.
2. WHEN the goal predicate is true at an observation, THE Explorer SHALL record that focus position as
   a goal node before classifying.
3. THE Explorer SHALL pass the goal node set and `stats.truncated` into `core.classify` and SHALL store
   the returned findings, after the adjustments in Requirements 11 to 13, in the trace.
4. WHEN the predicate first becomes true after a press that leaves the `DomSignature` and the focus
   selector unchanged, THE Explorer SHALL register a separate focus position for (same selector, goal
   reached) in that macro, so that the shortest replay to the goal node ends with the completing key
   and re-pressing it satisfies the predicate.
5. WHEN the predicate holds in the initial state, THE Explorer SHALL report the `completed` finding
   with an empty replay.
6. IF `task.goal` contains an invalid `urlMatches` pattern, THEN THE core predicate evaluator SHALL
   throw on its first evaluation, and THE Explorer SHALL propagate that error before any key is
   pressed.

Implemented in `packages/explorer/src/explore.ts` (`observe`, `locate`: key `[selector, goal]`) and
`packages/core/src/predicate.ts`. Covered by `packages/explorer/src/explore.test.ts` ("records an
inline goal at the focus position limit without adding a focus position" expects replay
`['Tab','Enter']`) and `packages/explorer/test/acceptance/at2-haunted-settings.test.ts` (the completed
replay reveals "Settings saved" in a fresh context). Criteria 5 and 6 have no explorer-level test;
`packages/cli/src/traces.ts` `readTask` shape-checks a task but does not validate the pattern.

### Requirement 7: Trace output

**User Story:** As the web app and the CLI, I want traces that diff cleanly between runs, so that
golden traces can be committed.

#### Acceptance Criteria

1. WHEN `writeTrace` runs, THE Explorer SHALL create parent directories and write
   `JSON.stringify(trace, null, 2)` followed by a newline.
2. WHEN the Explorer emits a trace, THE `steps` SHALL be one continuous representative replay in a
   single fresh context, `i` starting at 1 and rising by 1 per press, each step naming the key, the
   node and `t` (milliseconds since the replay began). The path SHALL be the `completed` replay if
   present; otherwise a trap's replay, one Tab lap and `Escape` (when allowed); otherwise an
   intentional loop's replay plus `Escape` (when allowed); otherwise a `blocked` finding's (empty)
   replay.
3. IF a representative step lands on a state the Explorer never registered, THEN THE Explorer SHALL end
   the step list there, and IF the deadline has already passed, THEN THE Explorer SHALL return no steps
   without changing `stats.truncated`.
4. THE Explorer SHALL set `schema` to `'tabquest.trace/v1'`, `engine` to `'playwright'` and `browser`
   to `<browser name> <browser version>`, and `stats.presses` SHALL count every real press including
   probe replays and the representative replay.
5. THE Explorer SHALL emit `nodes` and `macros` sorted by key and `edges` sorted by `from`, `key`, `to`.
6. WHEN two runs of the same task on the same build are compared, THE `nodes` ids, `edges` and
   `findings` (kind, nodes, container, replay, explanation) SHALL be equal; `recordedAt`, `stats.ms` and
   `steps[].t` MAY differ.
7. THE repository SHALL validate every committed or freshly recorded trace against
   `packages/core/schema/trace.v1.json` with `pnpm check:schema` (`scripts/validate-traces.mjs`).

Implemented in `packages/explorer/src/writeTrace.ts` and `packages/explorer/src/explore.ts`
(`recordSteps`, `representativePath`, the return statement). Covered by
`packages/explorer/src/explore.test.ts` (`writeTrace` block, "is reproducible: 5 runs…", step-index and
step-node assertions), `packages/explorer/test/acceptance/at4-determinism.test.ts` (5 runs for each of
cursed-checkout, haunted-settings, cursed-checkout-fixed, asserting not truncated) and
`.github/workflows/golden.yml` (`pnpm check:schema`, `check-traces.mjs`, `stable-trace.mjs`). No
explorer unit test runs `ajv`; macros and node bodies are not compared in AT4 beyond the explorer's
own `canonical` in `explore.test.ts`. `writeTrace` does not validate before writing.

### Requirement 8: Fixtures and deployment reality (guardrail 4)

**User Story:** As a judge on the live site, I want the demo to replay real recordings, so that what I
see is what the tool actually measured.

#### Acceptance Criteria

1. THE Explorer SHALL produce traces only by exploring a live page over Playwright and SHALL NOT expose
   an in-page code path that fabricates one.
2. WHEN the hosted demo shows an exploration, THE demo SHALL play back a trace recorded by real
   Playwright in CI (`.github/workflows/golden.yml` commits `traces/golden/*.trace.json`).
3. WHEN `TaskSpec.startUrl` is a path and a base URL is supplied, THE CLI SHALL resolve it under the
   base path, adding a trailing slash to the base and preserving the query string, and SHALL write the
   original repo-relative `startUrl` back into the trace.
4. THE Explorer SHALL explore one page in one Chromium browser instance per run.

Implemented in `packages/cli/src/url.ts` (`resolveTaskUrl`, `baseUrlFrom`),
`packages/cli/src/commands.ts` (`exploreTask`) and `packages/cli/src/engine.ts`. Covered by
`packages/cli/src/url.test.ts`.

### Requirement 9: Error behaviour

**User Story:** As the person running the CLI, I want a failed exploration to say what broke, so I can
fix the page or the task.

#### Acceptance Criteria

1. IF the browser closes, a selector is invalid, or the page throws, THEN THE Recorder SHALL propagate
   the Playwright error unchanged.
2. WHEN the deadline passes after the initial state was recorded, THE Explorer SHALL return a
   truncated trace; WHEN the deadline passes before the initial state is recorded, THE Explorer SHALL
   throw `ExplorationTimeout`, and IF the initial state cannot be recorded within the bounds, THEN THE
   Explorer SHALL throw an `Error` naming the initial state.
3. WHEN a probe rejects with an error other than `ExplorationTimeout`, THE Explorer SHALL rethrow it.
4. THE Recorder SHALL NOT write to `console`.

Implemented in `packages/explorer/src/recorder/index.ts`, `packages/explorer/src/reset.ts`
(`ExplorationTimeout`) and `packages/explorer/src/explore.ts` (`probeMacro`, initial-state guard).
Covered by `packages/explorer/src/recorder/recorder.test.ts` ("still propagates failures…") and
`packages/explorer/src/explore.test.ts` ("returns a partial trace…"). Initial-state timeouts and
non-timeout probe errors have no test.

### Requirement 10: Testability

**User Story:** As a reviewer, I want fast unit coverage of the snapshot and signature logic plus
real-browser tests, so that the recorder is trusted at both levels.

#### Acceptance Criteria

1. WHEN unit tests run, THE Recorder tests SHALL exercise `snapshotFocus`, `domSignature` and
   `pressKey` against `page.setContent()` fixtures in Chromium without a dev server.
2. WHEN the recorder test runs, THE Recorder SHALL yield ten `FocusSnapshot`s for ten Tab presses with
   the expected selectors, and SHALL give identical snapshots, signatures and logs for the same content
   recorded twice.
3. WHEN a modal opens in a recorder test, THE signature SHALL change and `inDialog` SHALL equal the
   modal's name.
4. THE CI workflows SHALL run `pnpm exec playwright install --with-deps chromium` before the browser
   tests.
5. THE repository SHALL contain no skipped or todo tests in `packages/explorer` and `packages/cli`;
   THE Codegen SHALL emit exactly one `test.skip` placeholder, in generated output only, when a trace has
   nothing testable.
6. THE acceptance suite (`pnpm --filter @tabquest/explorer test:acceptance`) SHALL assert AT1 to AT4
   against the real fixtures and SHALL run before golden traces are published.

Implemented in `packages/explorer/src/recorder/recorder.test.ts`, `.github/workflows/ci.yml`,
`.github/workflows/golden.yml` and `packages/explorer/test/acceptance/*.test.ts`. The "one Escape
returns focus to the opener" step of the original criterion 10.3 is not in
`recorder.test.ts`.

### Requirement 11: Findings the explorer adjusts after classification

**User Story:** As a reviewer, I want findings that name the page's real problem once, so that I can
trust each one.

#### Acceptance Criteria

1. THE Explorer SHALL classify with `core.classify(graph, start, goalNodes, nodes, truncated)` and SHALL
   NOT assign `trap` itself.
2. IF `stats.truncated` is true, THEN THE Explorer SHALL pass `truncated: true` so that no `trap` and no
   `blocked` finding is produced.
3. IF every node of a `trap` finding has `focus.tag === 'iframe'`, THEN THE Explorer SHALL drop that
   finding, because the top-level recorder cannot tell two positions inside one iframe apart.
4. WHEN the same dialog (same kind, URL path, container and control set) appears as a ring in several
   macro states, THE Explorer SHALL report one finding with the shortest replay.
5. THE Explorer SHALL replace each core `focus-lost` finding with one that lists only nodes reached by a
   same-document move from a focused control (source `isBody` false, target `isBody` true, different
   macro), and its replay SHALL be the shortest path to the moving node plus the moving key; WHEN no
   such edge exists, THE Explorer SHALL emit no replacement for that core finding
   (`sameDocumentFocusLoss`). This rule governs only the finding returned by core. The inconclusive
   disclosures of 11.6 and 11.8 are added after it and do not need a same-document move.
6. IF a `trap` from core can reach a `<body>` vertex that has two or more observed incoming `Enter`,
   `Space` or `Escape` edges (from distinct routes, self-edges excluded), and for at least one of
   those edges an allowed `Tab` direction was not tested after it, THEN THE Explorer SHALL classify
   again with `truncated: true` (so no `trap` and no `blocked` is reported) and SHALL add a
   `focus-lost` finding on that `<body>` vertex whose explanation begins "Exploration is
   inconclusive". Ordinary `Tab`/`Shift+Tab` arrivals on `<body>` SHALL NOT count toward this
   ambiguity (`unresolvedBodyReachableFromTrap`, GOAL.md trap Decision, #108).
7. WHEN `Enter`, `Space` or `Escape` leaves focus on `<body>`, THE Recorder SHALL keep the preceding
   control's selector as a hint (`__tqBodyOrigin` in `recorder/page-runtime.ts`), and THE Explorer
   SHALL test the allowed `Tab` directions from newly reached navigation entries (`walkNavigation`)
   before treating missing navigation as evidence.
8. WHEN a `Tab` or `Shift+Tab` leaves focus on the same element and that element is an iframe or a
   shadow host (`focusBoundary`), THE Explorer SHALL stop that walk, set `stats.truncated` to true and
   add one `focus-lost` finding on that node, with `replay` the shortest path to it plus the crossing
   key, whose explanation begins "Exploration stopped at an iframe boundary" or "Exploration stopped
   at a shadow-root boundary". The finding discloses an inconclusive run; it does not claim focus was
   lost (#109, focus-graph-core Requirement 14.3).

Implemented in `packages/explorer/src/explore.ts` (`dedupeDialogRings`, `sameDocumentFocusLoss`,
the iframe filter in `rawFindings`, `addEdge`'s `sameDocumentEdges`). Covered by
`packages/explorer/src/explore.test.ts` ("reports one trap with a complete replay when the same dialog
opens over two page states", "reports one escapable loop and keeps same-page focus loss separate from
navigation", "keeps focus loss when a same-document route change moves focus to the body", "stops at
an iframe boundary without calling it a keyboard trap", "reports shadow-blur as inconclusive at the
shadow-root boundary") and, for truncation, in
`packages/core/src/core.test.ts` and `packages/core/src/pbt.test.ts`, and at explorer level by
`test/acceptance/bounds.test.ts` (Requirement 17). The ambiguity rule (11.6) is covered by
`explore.test.ts` ("marks untested routes through body inconclusive on %s").

### Requirement 12: The classifications the acceptance tests pin

**User Story:** As the demo operator, I want the three fixtures to produce the verdicts the video
shows, so that the demo is true.

#### Acceptance Criteria

1. WHEN the Explorer runs `tasks/cursed-checkout.task.json`, THE trace SHALL contain exactly one `trap`
   whose container is "Join the Coven", a replay of at most 15 keys, `stats.truncated` false,
   `stats.ms` at most 90 000, and exactly one `blocked` finding whose explanation names the tested keys and
   the reachable focus positions.
2. WHEN the Explorer runs `tasks/haunted-settings.task.json`, THE trace SHALL have `stats.truncated`
   false, contain no `trap`, at
   least one `intentional-loop` in "Choose your familiar", and a `completed` replay that reveals
   "Settings saved" in a fresh context.
3. WHEN the Explorer runs `tasks/cursed-checkout-fixed.task.json`, THE trace SHALL contain no `trap`, no
   `blocked`, a non-empty `completed` replay that reveals "Order placed" in a fresh context, and
   `stats.truncated` false.
4. WHEN a named dialog ring has an `Escape`, or an `Enter`/`Space` on a button or link, that reaches
   page-level focus or the goal without re-entering the ring, THE Explorer SHALL report
   `intentional-loop`, not `trap`. A qualifying exit that blurs to `<body>` and can recover only by
   re-entering the ring, or that leads to a dead end, does not qualify. An `Escape` that blurs to
   `<body>`, from which a later `Tab` recovers outside the ring, does (Chromium `blur-modal`;
   focus-graph-core Requirements 4.4 and 5.2).

Implemented by `packages/explorer/src/explore.ts` with `packages/core/src/classify.ts`. Covered by
`packages/explorer/test/acceptance/at1-cursed-trap.test.ts`, `at2-haunted-settings.test.ts`,
`at3-fixed-completed.test.ts` and `packages/explorer/test/acceptance/check-traces.mjs` (run on the
published files in `.github/workflows/golden.yml`).

### Requirement 13: Codegen

**User Story:** As an engineer fixing a finding, I want an exported Playwright test that asserts the
desired behaviour, so that the test is red before the fix and green after it.

#### Acceptance Criteria

1. WHEN `generateSpec(trace)` runs, THE Codegen SHALL return the same bytes for the same trace, using no
   clock, random value or Map iteration order.
2. WHEN a `trap` finding has a container, THE Codegen SHALL emit a test that replays the finding's keys,
   asserts the dialog is visible, presses `Escape`, and requires the dialog to be hidden and focus to
   leave it; WHEN the trace has a focusable button or link inside the container named like
   close/dismiss/cancel, THE Codegen SHALL also emit a close-control test.
3. WHEN a `trap` finding has no container, THE Codegen SHALL report it as a comment and emit no test
   for it.
4. WHEN the trace has a `completed` finding, THE Codegen SHALL emit a goal test that replays the
   shortest completed replay and asserts the task's goal predicate; WHEN it has none, THE Codegen SHALL
   emit only a comment.
5. IF the trace yields no test and no comment-only goal block, THEN THE Codegen SHALL emit a single
   `test.skip` placeholder with a stated reason, so that Playwright does not report "No tests found" and
   the file claims nothing about the page.
6. THE Codegen SHALL read the base URL from `TABQUEST_BASE_URL` (default `http://localhost:4173/`) and
   let `TABQUEST_TASK_URL` override the whole task URL, so one spec runs against the cursed and the
   `?fixed=1` page.
7. THE generated file SHALL name its file `<task-id>.spec.ts` with path separators flattened
   (`specFileName`).

Implemented in `packages/explorer/src/codegen/index.ts`. Covered by
`packages/explorer/src/codegen/codegen.test.ts` (byte stability, trap test shape, container-less trap
comment, no close-control test without a focusable close control). AT5 (cursed spec fails, `?fixed=1`
passes) is asserted by `packages/explorer/test/acceptance/at5-codegen-polarity.test.ts` (Requirement 16,
#127).

### Requirement 14: CLI

**User Story:** As a developer or CI job, I want `tabquest explore`, `replay` and `codegen` with stable
exit codes, so that a pipeline can gate on keyboard traps.

#### Acceptance Criteria

1. WHEN `tabquest explore <task.json>` finishes, THE CLI SHALL print task, URL, stats and findings to
   standard error, print the trace JSON to standard output unless `--out` is given, otherwise write it
   via `writeTrace` with parent directories created, and exit by Requirement 14.2.
2. THE CLI SHALL exit `1` WHEN the findings contain a `trap` or `blocked` finding, `3` WHEN they do
   not and `stats.truncated` is true (printing "INCONCLUSIVE" to standard error), `0` otherwise, and
   `2` WHEN a usage error or a crash occurs (`exitCodeFor` in `packages/cli/src/traces.ts`, #109).
3. WHEN `tabquest replay <trace|dir>` runs, THE CLI SHALL re-explore each trace's task, print a diff of
   node set, edge set, findings and step order (ignoring `recordedAt`, `stats.ms`, `steps[].t`), and
   exit `1` WHEN any fresh run has a `trap` or `blocked` finding or `--fail-on-diff` is set and any
   trace differs, otherwise `3` WHEN any fresh run is truncated, otherwise `0`. WHEN `--diff-only` is
   set, THE CLI SHALL instead exit `1` only WHEN any trace differs from its fresh run, `3` WHEN none
   differs and any fresh run is truncated, otherwise `0`: the `trap`/`blocked` verdict of a fresh run
   is no longer a reason to exit `1` (findings stay part of the compared trace, so a changed finding still makes the trace differ), so a pipeline can tell "the page drifted from
   its recording" apart from "the page is still cursed" (a golden trace of a trap fixture is a trap by
   design). `--diff-only` wins over `--fail-on-diff` WHEN both are given. WITHOUT `--diff-only`, THE
   CLI's exit codes are unchanged.
4. WHEN `tabquest codegen <trace> --out <dir>` runs, THE CLI SHALL write `<dir>/<task-id>.spec.ts`, report
   test and comment counts on standard error, warn when the spec only holds a placeholder, and exit `0`.
5. THE CLI SHALL take the base URL from `--base` (alias `--base-url`), else `TABQUEST_BASE_URL`, else
   `http://localhost:4173/`.
6. THE CLI SHALL be the only package that writes to `process.stdout` and `process.stderr`
   (`packages/cli/src/bin.ts`).
7. WHEN `explore` returns a truncated trace with a `trap` or `blocked` finding, THE CLI SHALL exit `1`,
   not `3`; a truncated trace is never reported as clean (exit `0`).

Implemented in `packages/cli/src/{cli,commands,traces,url,engine,bin}.ts`. Covered by
`packages/cli/src/cli.test.ts` (exit codes 1, 0, 2, 2 on usage errors; "exits 3 and prints
INCONCLUSIVE when the run was truncated with no blocking finding"; "exits 1, not 3, when a truncated
run already found a trap") and `packages/cli/src/url.test.ts`.
`replay` with `--diff-only` is covered by "replay --diff-only" in `cli.test.ts` (identical trap trace
exits 0 although the fresh run has a trap, differing trace exits 1, truncated identical trace exits 3, a
differing trace that is also a trap exits 1, `--diff-only` wins over `--fail-on-diff`; the existing
"exits 1 when the fresh run finds a trap, even with identical traces" keeps the no-flag behaviour);
task 12.6. The rest of `replay` and `diff.ts` output is covered by the `replay` block of `cli.test.ts`
(timing fields ignored, a changed edge, a changed node set and finding, `--fail-on-diff`, a fresh trap),
and `codegen` output by its `codegen` block (byte stability, test and comment counts, the placeholder
warning); task 12.5.

### Requirement 15: Task files

**User Story:** As a task author, I want task files that run unchanged locally, in CI and under a
deployed prefix, so that one file describes one journey.

#### Acceptance Criteria

1. THE repository SHALL keep `tasks/cursed-checkout.task.json`, `tasks/cursed-checkout-fixed.task.json`
   and `tasks/haunted-settings.task.json` with `startUrl` as a path (`/cursed-checkout/`,
   `/cursed-checkout/?fixed=1`, `/haunted-settings/`), a `textVisible` goal ("Order placed", "Order
   placed", "Settings saved"), all five keys, and the `DEFAULT_BOUNDS` values 40, 80, 25, 90 000.
2. THE repository SHALL keep `tasks/tabquest-ui.task.json` for the TabQuest UI dogfood run, with keys
   `Tab`, `Shift+Tab`, `Space`, `Escape` (no `Enter`) and `timeoutMs` 300 000.
3. WHEN `tabquest explore` reads a task, THE CLI SHALL shape-check `id`, `title`, `startUrl`, `goal`,
   `keys` and `bounds` and exit `2` with the file path when one is missing.

Implemented in `tasks/*.task.json` and `packages/cli/src/traces.ts` (`readTask`). Covered by
`packages/explorer/test/acceptance/harness.ts` (`readTask`, `navigable`) and
`.github/workflows/dogfood.yml`.

### Requirement 16: AT5: the exported test is red on the bug and green on the fix (G-56)

**User Story:** As a developer handed a TabQuest finding, I want the exported `@playwright/test` file
to fail on the page that has the trap and pass on the fixed page, so that it works as a regression
test and not as a screenshot of the bug.

#### Acceptance Criteria

1. WHEN the acceptance suite runs, THEN it SHALL explore `tasks/cursed-checkout.task.json` with the
   default bounds against the fixture server that `test/acceptance/run.mjs` builds and serves, and
   SHALL generate the spec with `generateSpec` from that in-memory trace, not from a committed file.
2. WHEN the generated spec runs under `@playwright/test` (Chromium) against `/cursed-checkout/`, THEN
   every exported Escape `trap:` test SHALL fail at its keyboard-exit postcondition (the
   `toBeHidden` assertion right after Escape), with result status `failed`, exactly one error and
   that error located on the postcondition line of the generated file, and no other test SHALL
   fail, so the red result comes from the trap and not from setup, a navigation or browser error, a
   timeout or another assertion.
3. WHEN the same file runs against `/cursed-checkout/?fixed=1` (through `TABQUEST_TASK_URL`), THEN
   every test SHALL pass, at least one SHALL have run, and none SHALL be skipped.
4. The AT5 test SHALL wait only on real signals (the server answering, a child process exiting, the
   JSON report on disk) and SHALL NOT use a fixed sleep; it SHALL remove every file it wrote.

### Requirement 17: Each bound truncates honestly on a real fixture (G-56)

**User Story:** As a reviewer of issue #4, I want each exploration bound shown to stop a real run,
mark it truncated and withhold the `trap` verdict, so that a partial map is never sold as a finding.

#### Acceptance Criteria

1. WHEN Cursed Checkout is explored with a deliberately tiny `maxMacroStates`, `maxDepth` or
   `maxTabRing` (one bound tightened at a time, the rest default), THEN `stats.truncated` SHALL be
   true and the trace SHALL contain no `trap` finding.
2. WHEN `maxMacroStates` is tightened, THEN `stats.macroStates` and the number of `macros` SHALL be
   at most `maxMacroStates`.
3. WHEN `maxDepth` is tightened, THEN every recorded macro SHALL have a node reachable from the
   trace's initial node in at most `maxDepth` macro-to-macro edges, counted over the trace's own
   edges between focus nodes (an edge whose ends share a macro costs 0), never over macros collapsed
   into single vertices.
4. WHEN `maxTabRing` is tightened, THEN no macro SHALL hold more than `maxTabRing` nodes or distinct
   focus selectors.
5. WHEN the same task runs with its default bounds, THEN `stats.truncated` SHALL be false, so the
   tightened bound, and nothing else, is what truncated the runs above.
6. WHEN the wall-clock deadline (`timeoutMs`) passes after the start state is recorded, THEN
   `explore` SHALL return a schema-valid trace with `truncated: true`, no `trap` and no steps. The
   test SHALL make this deterministic by advancing the clock `explore` reads (`performance.now`) past
   the deadline at a structural point (the Nth fresh `BrowserContext`), not by sleeping or by a
   small real timeout whose outcome depends on machine speed.
7. Every trace produced under a tightened bound SHALL validate against
   `packages/core/schema/trace.v1.json` (Requirement 7.7).
