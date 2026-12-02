# Requirements Document

## Introduction

`packages/core` turns a recorded keyboard trace into a verdict. It hashes DOM signatures into macro
states, builds the focus graph, finds the rings a keyboard gets caught in, and classifies each one as
`trap`, `intentional-loop`, `blocked`, `completed` or `focus-lost`. It must be a pure function of the
trace — no browser, no clock, no randomness — so that the same trace always yields the same findings
(AT4) and every finding can be replayed.

Everything here implements `CoreApi` from `packages/core/src/types.ts`, which is frozen. The real
implementation shipped (G-15) as `kiroCore` in `packages/core/src/core.ts`; G-16 repointed the switch
point `packages/core/src/index.ts` (`export const core: CoreApi = kiroCore`) and removed `stub.ts`. The
seven stub scenarios survive as pinned fixtures in `packages/core/src/scenarios.ts` and
`packages/core/src/expected.ts`, asserted by `packages/core/src/core.test.ts`.

Two decisions sit around core rather than inside it. The explorer (`packages/explorer/src/explore.ts`)
decides `truncated`, builds `goalNodes`, and post-filters two finding kinds (iframe-only traps and
cross-document focus-lost); Requirement 14 and Requirement 15 record those boundaries. The canonical
trap definition is the GOAL.md Decision of 2026-12-02.

## Glossary

- **ring** — a strongly connected component of the graph restricted to `Tab`/`Shift+Tab` edges: the
  set of focus positions a keyboard user cycles through.
- **top-level ring** — the ring the first `Tab` press from `start` lands in. `start` is often
  `<body>`, so it is not itself part of the ring it opens.
- **qualifying exit** — an `Escape` edge, or an `Enter`/`Space` edge whose source is a `button` or
  `link` focus snapshot, leading out of a ring.
- **truncated** — the explorer stopped at a bound (`maxMacroStates`, `maxTabRing`, `maxDepth`,
  `timeoutMs`), so the graph is known to be incomplete.

## Requirements

### Requirement 1: Deterministic macro state hashing

**User Story:** As an explorer author, I want `stateHash` to be a pure function of the DOM
signature, so that two runs on the same page agree on which room is which.

#### Acceptance Criteria

1. WHEN `stateHash` is called twice with two `DomSignature` values that are field-for-field equal,
   THEN the system SHALL return the same `MacroId` both times.
2. The system SHALL derive the `MacroId` from `[url, openDialogs, expanded, focusableHash]` only,
   and SHALL NOT read a timestamp, `Math.random()`, object identity or iteration order of a `Set`.
3. WHEN two signatures differ in any one field, THEN the system SHALL return different `MacroId`
   values for the generated cases in the property test (Requirement 13).
4. WHEN `openDialogs` or `expanded` hold the same names in a different order, THEN the system SHALL
   return a different `MacroId`, because order is part of the state.
5. The system SHALL return a fixed-length lower-case hexadecimal string, so that a `NodeId` of the
   form `${MacroId}#${focusIndex}` parses unambiguously.
6. The system SHALL keep the encoding used by `stub.ts` (JSON array of the four fields, FNV-1a,
   32-bit, 8 hex characters), so traces recorded before G-16 stay interpretable after the switch.

### Requirement 2: Graph construction

**User Story:** As the classifier, I want one graph object from the trace's nodes and edges, so that
every traversal reads the same topology.

#### Acceptance Criteria

1. WHEN `buildGraph` receives a trace's `nodes` and `edges`, THEN the system SHALL return a `Graph`
   whose `nodes` set contains every node mentioned by either input.
2. WHEN several edges leave the same node, THEN the system SHALL keep all of them in input order in
   that node's adjacency list.
3. WHEN a node has no outgoing edge, THEN the system SHALL treat it as a dead end rather than
   inventing an edge.
4. The system SHALL NOT mutate the `edges` array or the `nodes` record it was given.
5. The system SHALL keep every edge it is given, duplicates included and in input order: the explorer
   already de-duplicates by `from`+`key`+`to` before writing a trace, and core must not reshape the
   evidence (the stub behaves the same way).

### Requirement 3: Rings over Tab and Shift+Tab only

**User Story:** As a reviewer, I want focus loops computed from Tab keys alone, so that an Escape
back to the opener cannot merge a modal with the page and hide the loop.

#### Acceptance Criteria

1. WHEN `scc` runs on a graph, THEN the system SHALL compute strongly connected components over the
   edges it is given, using an algorithm that does not recurse per node (Tarjan or equivalent
   iterative form) so a ring of 80 nodes cannot overflow the stack.
2. WHEN the caller restricts the graph to `Tab`/`Shift+Tab` edges, THEN the system SHALL report each
   Tab ring as exactly one component, and a pair of nodes joined only by `Escape` SHALL NOT be
   merged by that computation.
3. WHEN a node is not part of any cycle, THEN the system SHALL return it in a component of its own.
4. The system SHALL return components in a deterministic order (roots visited in sorted order, so
   components come out in reverse topological order, which is the order `classify` reports rings
   in) and with their node IDs sorted, so two runs on the same graph compare equal as JSON.
5. WHEN components are compared with brute-force mutual reachability on a generated graph, THEN the
   system SHALL agree with it for every generated case (Requirement 13).

### Requirement 4: A trap verdict needs complete evidence

**User Story:** As a keyboard user, I want TabQuest to name a trap only when it has seen every exit
fail, so that I can trust the red room.

#### Acceptance Criteria

1. WHEN a ring reachable from `start` has a `Tab`/`Shift+Tab` edge inside it, has no qualifying exit
   among its edges that leave the ring, does not contain `start`, shares no node with the top-level
   ring, cannot reach `start`, a top-level ring node or a goal node through edges of any key, and the
   trace is not truncated, THEN the system SHALL report a `trap` whose `nodes` are that component's
   sorted node IDs. A trap is "no qualifying exit", never "no edge of any key leaves".
   Covered by `packages/core/src/core.test.ts` and `packages/core/src/pbt.test.ts` (Property 4).
2. A press that moves focus without being a route out of the ring is not an exit: `Enter` on a
   textbox that lands in a dead end, or any key that leaves and never comes back, SHALL NOT count
   as a qualifying exit. `Escape` always qualifies, and so does `Enter`/`Space` on a `button` or
   `link` — the keys a user can be expected to try.
3. WHEN the trace's `stats.truncated` is true, THEN the system SHALL NOT report any `trap`, because
   missing exit evidence is not proof of no exit (issue #4).
4. WHEN a ring shares a node with the top-level ring, or a path of any key from it reaches `start`,
   the top-level ring or a goal node, THEN the system SHALL NOT report a `trap` for it.
5. WHEN the ring contains `start`, THEN the system SHALL NOT report a `trap` for it.
6. WHEN a `trap` is reported, THEN the system SHALL set `container` to the accessible name of the
   enclosing dialog when every non-`<body>` node in the component shares one `inDialog` value, and
   `null` otherwise (a ring of page controls, or a ring mixing two dialog names, has `container`
   `null`).
7. WHEN a `trap` is reported, THEN the system SHALL set `replay` to the shortest key sequence from
   `start` to the first node (in sorted order) of the component, an entry path and not a full lap,
   and pressing those keys on the live page SHALL land in the ring (Requirement 13, property 4).
8. The system SHALL compare rings against the top-level ring node-by-node, never by assuming a
   dialog's node IDs are a subset of the page's, because node IDs embed their macro ID.
9. WHEN a `trap` is reported, THEN the system SHALL set `explanation` to a sentence naming the
   dialog (when there is one), the number of controls in the ring and the control names.
   Covered by `packages/core/src/classify.ts` and `packages/core/src/core.test.ts`.

### Requirement 5: An escapable modal loop is never a trap

**User Story:** As a reviewer, I want the classifier to honour real exits, so that a correctly built
modal is never accused.

#### Acceptance Criteria

1. WHEN every non-`<body>` node of a ring shares one `inDialog` value and some edge leaves the ring
   through `Escape`, THEN the system SHALL report `intentional-loop`, never `trap`.
2. WHEN every non-`<body>` node of a ring shares one `inDialog` value and some edge leaves the ring
   through `Enter` or `Space` from a `button` or `link` snapshot, THEN the system SHALL report
   `intentional-loop`, never `trap`.
3. WHEN such an exit has been observed, even into a dead-end macro that never returns to the page
   ring, THEN the system SHALL still report `intentional-loop` and SHALL NOT report `trap`
   (issue #4). Covered by `packages/core/src/core.test.ts` and `packages/core/src/pbt.test.ts`
   (Regressions #4 and #15).
4. WHEN a ring contains `<body>` snapshots while a native `<dialog>` is open, THEN the system SHALL
   ignore those `<body>` nodes when deciding the ring's dialog name, so the ring stays
   `intentional-loop` (issue #15).
5. WHEN an `intentional-loop` is reported, THEN the system SHALL name the key and the source control
   that leaves in its `explanation`.
6. WHEN a ring has a qualifying exit but no single dialog name (a page ring, or a ring whose
   non-`<body>` nodes disagree on `inDialog`), THEN the system SHALL report neither `trap` nor
   `intentional-loop` for it, because a qualifying exit proves the ring can be left whatever the
   container. Covered by `packages/core/src/exits.test.ts`.
7. WHEN a ring has no qualifying exit but can reach `start`, the top-level ring or a goal through
   some other route, THEN the system SHALL report neither `trap` nor `intentional-loop` for it.

### Requirement 6: Bounds are respected and reported

**User Story:** As the demo operator, I want a bounded audit that admits when it stopped, so that a
partial run is never mistaken for a verdict.

#### Acceptance Criteria

1. WHEN the explorer hits `maxMacroStates`, `maxTabRing`, `maxDepth` or `timeoutMs`, or a probe
   replay misses its source node, THEN the explorer SHALL write `stats.truncated: true`
   (`packages/explorer/src/explore.ts`, covered by `packages/explorer/src/explore.test.ts`).
2. WHEN `classify` receives `truncated` true, THEN the system SHALL NOT report `trap` and SHALL NOT
   report `blocked`; `intentional-loop`, `completed` and `focus-lost` remain possible. Covered by
   `packages/core/src/pbt.test.ts` (Property 5).
3. The system SHALL treat a missing goal in a truncated trace as "not found yet" by emitting no
   `blocked` finding, so a partial run is never reported as a failed task.
4. The system SHALL NOT read `ExploreBounds` itself; bounds and the `truncated` flag arrive as trace
   data, so core stays a pure function of its inputs.

### Requirement 7: Completed tasks carry a shortest replay

**User Story:** As a judge, I want the winning path shown as keys I can copy, so that I can prove the
task finishes without a mouse.

#### Acceptance Criteria

1. WHEN at least one node of `goalNodes` is reachable from `start`, THEN the system SHALL report
   exactly one `completed` finding whose `nodes` is that node, `container` is `null`, and
   `explanation` is "Task completed keyboard-only in N key presses."
2. WHEN several goal nodes are reachable, THEN the system SHALL choose one whose replay has the
   fewest keys, breaking ties by node ID (goals are sorted before a stable minimum is taken), so the
   choice is deterministic. Covered by `packages/core/src/pbt.test.ts` (Property 8).
3. WHEN a `completed` finding is reported, THEN its `replay` SHALL be `shortestReplay(start, goal)`.
   The explorer builds `goalNodes` by evaluating the predicate at every observation and makes the
   goal flag part of a focus position's identity (`packages/explorer/src/explore.ts`, `observe` and
   `locate`), so a goal reached by an inline update with no `DomSignature` change is a distinct node
   and its replay includes the completing press. Covered by the `inline-goal` case in
   `packages/explorer/src/explore.test.ts`.
4. The system SHALL NOT report `completed` for a node absent from `goalNodes` or unreachable from
   `start`. WHEN no goal node is reachable, THEN no `completed` finding exists.

### Requirement 8: Blocked paths and lost focus

**User Story:** As the person fixing the site, I want to know when the task is impossible and when
focus fell to the body, so that I know which bug to fix first.

#### Acceptance Criteria

1. WHEN no `goalNodes` member is reachable from `start` and the trace is not truncated, THEN the
   system SHALL report one `blocked` finding with `nodes` `[start]`, `container` `null`, an empty
   `replay`, and an `explanation` stating how many focus positions were reachable and that the
   target is likely not keyboard-focusable. Covered by `packages/core/src/pbt.test.ts` (Property 8).
2. WHEN a reachable `<body>` node has an incoming edge whose source is in a different macro state,
   THEN the system SHALL report one `focus-lost` finding listing all such nodes, with `replay` the
   shortest path to the first of them in sorted order.
3. The system SHALL list `focus-lost` nodes sorted by node ID, so the finding is stable across runs.
4. WHEN `explore` receives a `focus-lost` finding from core, THEN the explorer SHALL keep only the
   nodes entered by a same-document edge whose source is a focused control (not `<body>`) and whose
   target is `<body>` in a different macro state, SHALL replace `replay` with the shortest path to
   that edge's source plus the edge's key, and SHALL drop the finding when no node qualifies. A
   navigation to a new document, or a `<body>`-to-`<body>` change, is not focus loss
   (`packages/explorer/src/explore.ts`, `addEdge` and `sameDocumentFocusLoss`; covered by the
   `variant-loop`, `same-document` and `iframe` cases in `packages/explorer/src/explore.test.ts`).

### Requirement 9: Predicate evaluation

**User Story:** As a task author, I want the five predicate forms to behave predictably, so that a
task file means one thing everywhere.

#### Acceptance Criteria

1. WHEN the predicate is `textVisible`, THEN the system SHALL match a case-sensitive substring of
   the context's `visibleText`.
2. WHEN the predicate is `urlMatches`, THEN the system SHALL test `ctx.url` against the pattern as a
   regular expression and SHALL treat an invalid pattern as an error, not as `false`.
3. WHEN the predicate is `focused`, THEN the system SHALL compare `ctx.focus.role` and
   `ctx.focus.name` for exact equality.
4. WHEN the predicate is `all`, THEN the system SHALL require every child to match; WHEN it is
   `any`, it SHALL require at least one child to match; an empty `all` SHALL be true and an empty
   `any` SHALL be false.
5. The system SHALL NOT mutate the predicate it was given.

### Requirement 10: Shortest replay

**User Story:** As the replay command, I want the fewest keys that reach a node, so that a probe and a
finding both replay cheaply and deterministically.

#### Acceptance Criteria

1. WHEN a path exists from `from` to `to`, THEN the system SHALL return the fewest-key sequence of
   keys that walks it.
2. WHEN several shortest paths exist, THEN the system SHALL return the one breadth-first search
   finds first, walking each node's adjacency in input order, so repeated calls on the same graph
   return the same keys.
3. WHEN no path exists, THEN the system SHALL return `null` rather than an empty array, because an
   empty array means "already there".
4. WHEN `from` equals `to`, THEN the system SHALL return an empty array.

### Requirement 11: Findings are plain-language evidence

**User Story:** As a screen-reader user, I want each finding explained in a sentence, so that the
nonvisual trace carries the same information as the maze (guardrail 3).

#### Acceptance Criteria

1. WHEN the system reports any finding, THEN `explanation` SHALL be a complete sentence naming the
   controls, keys and dialog involved, using the focus snapshot's accessible name and role.
2. The system SHALL NOT emit an empty `explanation`, a bare node ID, or colour/shape language.
3. WHEN a focus snapshot is missing for a node, THEN the system SHALL fall back to the node ID rather
   than throwing.
4. The system SHALL keep finding order deterministic: rings in component order, then `completed` or
   `blocked`, then `focus-lost`.

### Requirement 12: Scope

**User Story:** As the team, we want core to stay inside the product's guardrails, so that we never
overclaim.

#### Acceptance Criteria

1. The system SHALL analyse keyboard focus traversal within one page in one Chromium browser.
2. The system SHALL NOT evaluate screen-reader semantics, iframe contents, multiple browsers, or WCAG
   2.4.11; those are out of scope for the submission. The iframe boundary is enforced by the explorer
   (Requirement 14).
3. The system SHALL NOT scan an arbitrary URL: it consumes traces, and only the local CLI produces
   them.
4. The system SHALL NOT present a `trap` finding as a WCAG certification failure; findings are a
   bounded keyboard audit.

### Requirement 13: Property-based evidence

**User Story:** As a reviewer, I want the invariants checked on generated graphs, so that the seven
stub scenarios are not the only cases we trust.

#### Acceptance Criteria

1. WHEN the property suite runs, THEN each property SHALL execute at least 200 runs with fast-check
   (`NUM_RUNS` in `packages/core/src/test-arbitraries.ts`).
2. WHEN a property fails, THEN fast-check SHALL report its seed and shrunk counter-example in the CI
   log (fast-check default behaviour; no custom reporter is configured).
3. The system SHALL cover, at minimum: hash determinism and order sensitivity; SCC equals mutual
   reachability; an escapable loop is never a `trap`; a truncated graph never yields a `trap` or
   `blocked`; an observed qualifying exit beats a `trap`; a `<body>` node does not change a ring's
   dialog; every `trap`'s `replay` lands in its ring; `completed.replay` is shortest;
   `shortestReplay` equals BFS distance; findings are deterministic under edge shuffling. These live
   in `packages/core/src/pbt.test.ts` and `packages/core/src/exits.test.ts`.
4. The system SHALL keep the seven stub scenarios passing as the regression set; they are now pinned
   as `packages/core/src/scenarios.ts` inputs and `packages/core/src/expected.ts` outputs, asserted
   field by field in `packages/core/src/core.test.ts`. The stub file and `stub.test.ts` no longer
   exist.

### Requirement 14: Iframe boundaries never yield a trap

**User Story:** As a reviewer, I want focus inside an iframe never reported as a keyboard trap, so
that a limitation of the top-level recorder is not shown as a defect in the page.

#### Acceptance Criteria

1. WHEN `explore` receives a `trap` from core whose every node has focus tag `iframe`, THEN the
   explorer SHALL drop that finding, because the top-level recorder cannot tell two focus positions
   inside one iframe apart (`packages/explorer/src/explore.ts`, `explore`).
2. WHEN a page contains an iframe, THEN the explorer SHALL keep the iframe focus observations in the
   trace, and the trace SHALL contain no `trap` and no `focus-lost` finding for them. Covered by the
   `iframe` case in `packages/explorer/src/explore.test.ts`.
3. The system SHALL NOT claim to evaluate the contents of an iframe (Requirement 12.2); core itself
   has no iframe logic and relies on the explorer for this boundary.

### Requirement 15: Core holds no mutable state and exposes one API object

**User Story:** As an integrator, I want one `core` object whose functions are pure, so that the
explorer, CLI and web app can share it without hidden coupling.

#### Acceptance Criteria

1. THE `core` export of `packages/core/src/index.ts` SHALL be the `kiroCore` object of
   `packages/core/src/core.ts`, containing exactly the six `CoreApi` functions.
2. WHEN `classify` is called twice with the same arguments, THEN the system SHALL return equal
   findings in equal order. Covered by `packages/core/src/pbt.test.ts` (determinism property).
3. WHEN the recorded sample trace `traces/sample/cursed.sample.trace.json` is classified with an
   empty goal set, THEN the system SHALL return exactly the findings recorded in that file (one
   `trap` and one `blocked`). Covered by `packages/core/src/core.test.ts`.
4. The system SHALL NOT write to `process.stdout`, read the clock or use randomness.
