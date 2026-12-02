# Requirements Document

## Introduction

`packages/explorer` is the only part of TabQuest that touches a browser. It records where keyboard
focus really goes (`src/recorder/**`), explores a task's key space under explicit bounds
(`explore.ts`, `reset.ts`), and writes a schema-valid `Trace` (`writeTrace.ts`). Its output is
evidence: an edge exists only because a real Playwright key press produced it, and two runs of the
same task on the same build must agree (AT4), or every claim TabQuest makes is unfounded.

Requirements below use `Trace`, `TaskSpec`, `FocusSnapshot`, `DomSignature`, `ExploreBounds` and
`Key` from `packages/core/src/types.ts` (frozen). Canonical form for the graph is
`packages/core/schema/trace.v1.json`.

## Glossary

- **macro state** — one `DomSignature` (URL path, open dialogs, expanded controls, focusable hash);
  its `MacroId` is `stateHash(signature)`.
- **ring walk** — Tab presses from a macro's entry focus until a focus position repeats or
  `maxTabRing` is reached.
- **probe** — one `Enter`, `Space` or `Escape` press from a known focus position, executed in a fresh
  context to find the resulting macro state.
- **truncated** — a bound stopped the exploration, so the trace is knowingly incomplete.

### Requirement 1 — Record only real keyboard focus

**User Story:** As a reviewer, I want every trace edge to come from a genuine key press, so that the
audit describes a page a keyboard user could actually use.

#### Acceptance Criteria

1. WHEN the explorer moves focus, THEN the system SHALL use Playwright's `page.keyboard.press` with
   `'Tab'`, `'Shift+Tab'`, `'Enter'`, `' '` (Space) or `'Escape'`, mapping `Key` to those names in one
   table.
2. The system SHALL NOT synthesise `KeyboardEvent`s or call `element.focus()` to reach a focus
   position.
3. WHEN a key press triggers a navigation, THEN the system SHALL treat the destroyed execution
   context as a document swap, settle the new document and continue, and SHALL NOT press the same
   key again.
4. WHEN focus does not move after a press, THEN the system SHALL record the self-edge rather than
   guessing that the press failed.
5. The system SHALL expose the ordered `focusin` log so a caller can compare what the keys did with
   what the explorer recorded.

### Requirement 2 — Stable focus snapshots

**User Story:** As the classifier, I want each snapshot to name the focused control the same way on
every run, so that node IDs and findings are reproducible.

#### Acceptance Criteria

1. WHEN `snapshotFocus` runs, THEN the system SHALL return the focused element's selector, role,
   accessible name, tag, enclosing dialog name, rect, `visibleFocus` and `isBody` as a
   `FocusSnapshot`.
2. WHEN the focused element has an `id`, THEN the system SHALL prefer `#id`; otherwise `[data-testid]`,
   then a role+name selector that matches exactly one element, then a structural path — and SHALL
   return a selector that resolves to that same element.
3. WHEN the active element is the document body, THEN the system SHALL return the body snapshot with
   `selector: 'body'`, `isBody: true`, `role: null` and `inDialog: null`.
4. WHEN the focused element sits inside an open `<dialog>` or `[role=dialog][aria-modal=true]`, THEN
   the system SHALL set `inDialog` to that container's accessible name, and `null` otherwise.
5. WHEN computing `visibleFocus`, THEN the system SHALL require `:focus-visible` **and** a painted
   indicator: a non-transparent outline with width > 0, or a box-shadow with a non-zero, non-fully
   transparent shape.
6. The system SHALL compute role and accessible name from ARIA attributes, then the computed role,
   then the element's own text, so the snapshot does not depend on a library.

### Requirement 3 — DOM signatures

**User Story:** As the explorer, I want one signature per visible state, so that a modal opening is a
new room and a repaint is not.

#### Acceptance Criteria

1. WHEN `domSignature` runs, THEN the system SHALL return the URL, the accessible names of open
   dialogs, the names of `[aria-expanded=true]` controls, and a hash of the ordered list of
   focusable selectors.
2. WHEN the focusable set changes order or content, THEN the focusable hash SHALL change.
3. WHEN only the focused element changes within one focusable set, THEN the signature SHALL NOT
   change, because focus position is a node inside the macro, not a new macro.
4. The system SHALL compute the focusable hash deterministically from the document order of tabbable
   elements, with no timing or identity input.
5. The system SHALL return dialog and expanded names in the order they appear in the document.

### Requirement 4 — Two-level, bounded exploration

**User Story:** As the demo operator, I want exploration that finishes inside 90 seconds and admits
its limits, so that a partial run is never shown as a verdict.

#### Acceptance Criteria

1. WHEN exploring a macro state, THEN the system SHALL walk the Tab ring from the entry focus until a
   node repeats or `maxTabRing` presses are spent, recording one edge per press.
2. WHEN the Tab ring is walked, THEN the system SHALL walk `Shift+Tab` from the same entry focus,
   record those presses as `Shift+Tab` edges, and compare the ring with the reverse of the Tab ring.
   A mismatch SHALL fail the explorer's own suite and SHALL be named in a finding's `explanation`
   (the only free-text field in the frozen `Trace`), never assumed away — the comparison is
   derivable from `edges`, so no contract change is needed.
3. WHEN probing `Enter`, `Space` or `Escape` from a focus position, THEN the system SHALL open a
   fresh `BrowserContext`, replay the known shortest key prefix, confirm the replay landed on the
   source node, and only then press the probe key.
4. WHEN a replay misses its source node, THEN the system SHALL set `stats.truncated` and SHALL NOT
   invent the edge.
5. WHEN a probe yields an unseen signature, THEN the system SHALL enqueue that macro state in
   breadth-first order.
6. The system SHALL respect `maxMacroStates` (discovered states including the start state),
   `maxTabRing` (presses per ring and focus positions stored per macro), `maxDepth` (macro-to-macro
   transitions along a shortest path; ring presses do not count) and `timeoutMs` (whole run, wall
   clock), and SHALL set `stats.truncated` when any of them stops the run.
7. WHEN the deadline passes, THEN the system SHALL abort the current browser work, close its contexts
   and return the trace collected so far with `truncated: true`.
8. The system SHALL use one fixed context configuration (1280×720, DPR 1, `en-US`, UTC) for every
   context it opens, so geometry is identical between runs.

### Requirement 5 — Waiting without sleeps

**User Story:** As a reviewer, I want synchronisation on real browser signals, so that the suite is
neither flaky nor slow.

#### Acceptance Criteria

1. WHEN a key press has been dispatched and before focus is snapshotted, THEN the system SHALL wait
   for two `requestAnimationFrame` callbacks.
2. The system SHALL NOT contain `waitForTimeout`, `setTimeout` used as a sleep, or any fixed-duration
   delay for synchronisation, in source or tests.
3. WHEN the document changes under an evaluation, THEN the system SHALL wait for the new document's
   load state and take its animation frames there instead of failing.
4. The system SHALL retry a document swap a bounded number of times and SHALL surface every other
   error unchanged.

### Requirement 6 — Evaluate the task and record goal nodes

**User Story:** As the classifier, I want the goal nodes marked in the trace, so that `completed` is a
fact from the recording, not a re-interpretation.

#### Acceptance Criteria

1. WHEN a node's page context is reachable after a press, THEN the system SHALL evaluate
   `task.goal` with `core.evaluate` against that context (URL, visible text, focus snapshot).
2. WHEN the predicate is true at a node, THEN the system SHALL record that node as a goal node before
   classifying.
3. The system SHALL pass the goal node set and `stats.truncated` into `core.classify` and SHALL store
   the returned findings in the trace.
4. WHEN the predicate first becomes true after a press that leaves the `DomSignature` and the focus
   selector unchanged, THEN the system SHALL append that key to the `completed` finding's `replay`,
   because `DomSignature` carries no visible text and the node alone cannot distinguish the state
   before the press from the one after it. Re-pressing the stored replay SHALL satisfy the predicate.
5. The system SHALL evaluate the predicate in the initial state too, before any press, so a task that
   is already complete is reported with an empty replay rather than never found.
6. WHEN a key is not listed in `task.keys`, THEN the system SHALL NOT press it.

### Requirement 7 — Trace output

**User Story:** As the web app and the CLI, I want traces that validate against the published schema
and diff cleanly between runs, so that golden traces can be committed.

#### Acceptance Criteria

1. WHEN writing a trace, THEN the system SHALL produce `JSON.stringify(trace, null, 2)` with a
   trailing newline, creating parent directories.
2. WHEN the explorer emits a trace, THEN `steps` SHALL be one continuous representative replay from
   the start state — `i` starting at 1 and increasing by 1 per press, each step naming the key and
   the node it landed on — not the union of exploration branches; `stats.presses` SHALL count every
   real press.
3. WHEN the explorer emits a trace, THEN `schema` SHALL be `'tabquest.trace/v1'`, `engine`
   `'playwright'` and `browser` the recorded Chromium version.
4. The system SHALL validate its own output against `packages/core/schema/trace.v1.json` in tests, and
   `pnpm check:schema` SHALL validate every committed trace.
5. WHEN two runs of the same task on the same build are compared, THEN `nodes`, `macros`, `edges` and
   `findings` SHALL be equal; only `recordedAt` (and the timing numbers in `stats`) may differ.
6. The system SHALL NOT write a trace that fails schema validation, even when the run was truncated.

### Requirement 8 — Fixtures and deployment reality (guardrail 4)

**User Story:** As a judge on the live site, I want the demo to replay real recordings, so that what
I see is what the tool actually measured.

#### Acceptance Criteria

1. The system SHALL only produce traces by exploring a live page over Playwright; it SHALL NOT expose
   an in-page code path that fabricates one.
2. WHEN the hosted demo shows an exploration, THEN it SHALL play back a trace recorded by real
   Playwright in CI.
3. WHEN `TaskSpec.startUrl` is a path and a base URL is supplied, THEN the caller SHALL resolve it
   under that base path, preserving any query string (`?fixed=1`).
4. WHEN the explorer runs, THEN it SHALL stay inside the fixture under test: one page, one browser,
   Chromium only, no iframes.

### Requirement 9 — Error behaviour

**User Story:** As the person running the CLI, I want a failed exploration to say what broke, so I can
fix the page or the task.

#### Acceptance Criteria

1. WHEN the browser closes, a selector is invalid, or the page throws, THEN the system SHALL propagate
   the error with the key or selector in the message.
2. WHEN a timeout occurs, THEN the system SHALL distinguish it from a page error (a distinct error
   type) and SHALL still return a truncated trace.
3. The system SHALL NOT swallow an error to make a run look successful, and SHALL NOT log from inside
   the recorder.
4. WHEN a task's goal references an invalid `urlMatches` pattern, THEN the failure SHALL surface at
   task load, not silently as "goal never reached".

### Requirement 10 — Testability

**User Story:** As a reviewer, I want fast unit coverage of the snapshot and signature logic plus a
real browser test, so that the recorder is trusted at both levels.

#### Acceptance Criteria

1. WHEN unit tests run, THEN they SHALL exercise `snapshotFocus`, `domSignature` and `pressKey` against
   `page.setContent()` fixtures in Chromium, without a dev server.
2. WHEN the recorder test runs, THEN 10 `Tab` presses SHALL yield 10 `FocusSnapshot`s with resolvable,
   stable selectors, and repeated navigation to the same content SHALL produce identical signatures.
3. The system SHALL include a test where a modal opens: the signature changes, `inDialog` is the
   modal's name, and one `Escape` returns focus to the opener.
4. The system SHALL run its browser tests in CI with `pnpm exec playwright install --with-deps
   chromium` already provisioned.
5. No test SHALL be skipped or marked todo; a failing recorder test blocks the merge.

### Requirement 11 - AT5: the exported test is red on the bug and green on the fix (G-56)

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

### Requirement 12 - Each bound truncates honestly on a real fixture (G-56)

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
   `packages/core/schema/trace.v1.json` (Requirement 7.6).
