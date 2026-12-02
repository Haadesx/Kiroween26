# Requirements Document

## Introduction

`packages/core` turns a recorded keyboard trace into a verdict. It hashes DOM signatures into macro
states, builds the focus graph, finds the rings a keyboard gets caught in, and classifies each one as
`trap`, `intentional-loop`, `blocked`, `completed` or `focus-lost`. It must be a pure function of the
trace — no browser, no clock, no randomness — so that the same trace always yields the same findings
(AT4) and every finding can be replayed.

Everything here implements `CoreApi` from `packages/core/src/types.ts`, which is frozen. `stub.ts`
currently satisfies these requirements in the small; this spec is what the real implementation
(G-15, claimed under GOAL.md like any other item) has to satisfy in general, and what keeps the seven
stub scenarios passing after the switch point in `packages/core/src/index.ts` moves (G-16).

## Glossary

- **ring** — a strongly connected component of the graph restricted to `Tab`/`Shift+Tab` edges: the
  set of focus positions a keyboard user cycles through.
- **top-level ring** — the ring the first `Tab` press from `start` lands in. `start` is often
  `<body>`, so it is not itself part of the ring it opens.
- **qualifying exit** — an `Escape` edge, or an `Enter`/`Space` edge whose source is a `button` or
  `link` focus snapshot, leading out of a ring.
- **truncated** — the explorer stopped at a bound (`maxMacroStates`, `maxTabRing`, `maxDepth`,
  `timeoutMs`), so the graph is known to be incomplete.

### Requirement 1 — Deterministic macro state hashing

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

### Requirement 2 — Graph construction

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

### Requirement 3 — Rings over Tab and Shift+Tab only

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
4. The system SHALL return components in a deterministic order and with their node IDs sorted, so
   two runs on the same graph compare equal as JSON.
5. WHEN components are compared with brute-force mutual reachability on a generated graph, THEN the
   system SHALL agree with it for every generated case (Requirement 13).

### Requirement 4 — A trap verdict needs complete evidence

**User Story:** As a keyboard user, I want TabQuest to name a trap only when it has seen every exit
fail, so that I can trust the red room.

#### Acceptance Criteria

1. WHEN a reachable ring has a `Tab`/`Shift+Tab` edge inside it, carries no qualifying exit, is
   not the top-level ring, cannot reach the top-level ring or a goal node through any key, and the
   trace is not truncated, THEN the system SHALL report a `trap` whose `nodes` are that component's
   node IDs.
2. A press that moves focus without being a route out of the ring is not an exit: `Enter` on a
   textbox that lands in a dead end, or any key that leaves and never comes back, SHALL NOT count
   as a qualifying exit. `Escape` always qualifies, and so does `Enter`/`Space` on a `button` or
   `link` — the keys a user can be expected to try.
3. WHEN the trace's `stats.truncated` is true, THEN the system SHALL NOT report any `trap`, because
   missing exit evidence is not proof of no exit (issue #4).
4. WHEN a ring is the top-level ring, or a path from it reaches the top-level ring, THEN the system
   SHALL NOT report a `trap` for it.
5. WHEN the ring contains `start`, THEN the system SHALL NOT report a `trap` for it.
6. WHEN a `trap` is reported, THEN the system SHALL set `container` to the accessible name of the
   enclosing dialog when every non-`<body>` node in the component shares one `inDialog` value, and
   `null` otherwise.
7. WHEN a `trap` is reported, THEN the system SHALL set `replay` to the shortest key sequence from
   `start` to a node of the component, and pressing those keys on the live page SHALL reproduce the
   ring (Requirement 13, property 4).
8. The system SHALL compare rings against the top-level ring node-by-node, never by assuming a
   dialog's node IDs are a subset of the page's, because node IDs embed their macro ID.

### Requirement 5 — An escapable modal loop is never a trap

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
   (issue #4).
4. WHEN a ring contains `<body>` snapshots while a native `<dialog>` is open, THEN the system SHALL
   ignore those `<body>` nodes when deciding the ring's dialog name, so the ring stays
   `intentional-loop` (issue #15).
5. WHEN an `intentional-loop` is reported, THEN the system SHALL name the key and the source control
   that leaves in its `explanation`.

### Requirement 6 — Bounds are respected and reported

**User Story:** As the demo operator, I want a bounded audit that admits when it stopped, so that a
partial run is never mistaken for a verdict.

#### Acceptance Criteria

1. WHEN the explorer hits `maxMacroStates`, `maxTabRing`, `maxDepth` or `timeoutMs`, THEN the trace
   SHALL carry `stats.truncated: true`.
2. WHEN a trace is truncated, THEN the system SHALL NOT report `trap`, and SHALL NOT report `blocked`
   from missing reachability alone.
3. The system SHALL treat a missing goal in a truncated trace as "not found yet", and SHALL describe
   that in plain language rather than as a failed task.
4. The system SHALL NOT read `ExploreBounds` itself; bounds and the `truncated` flag arrive as trace
   data, so core stays a pure function of its inputs.

### Requirement 7 — Completed tasks carry a shortest replay

**User Story:** As a judge, I want the winning path shown as keys I can copy, so that I can prove the
task finishes without a mouse.

#### Acceptance Criteria

1. WHEN at least one reachable node satisfies the task's goal predicate, THEN the system SHALL report
   one `completed` finding whose `nodes` is that node.
2. WHEN several goal nodes are reachable, THEN the system SHALL choose one whose replay has the
   fewest keys, breaking ties by node ID, so the choice is deterministic.
3. WHEN a `completed` finding is reported, THEN its `replay` SHALL be a shortest path from `start`
   to the goal node, and re-pressing those keys on the live page SHALL satisfy the predicate again.
   When the goal became true without a change of `DomSignature` (visible text is not part of it), the
   explorer SHALL append the press that completed it, so the stored replay still satisfies the
   predicate; core's shortest path is a prefix of that replay, never a substitute for it.
4. The system SHALL NOT report `completed` from a predicate that was never evaluated on a reachable
   node.

### Requirement 8 — Blocked paths and lost focus

**User Story:** As the person fixing the site, I want to know when the task is impossible and when
focus fell to the body, so that I know which bug to fix first.

#### Acceptance Criteria

1. WHEN no reachable node satisfies the goal and the trace is not truncated and no `completed`
   finding exists, THEN the system SHALL report one `blocked` finding that reports the start node
   and why (for example, the target is not keyboard-focusable).
2. WHEN focus lands on `<body>` after a change of macro state, THEN the system SHALL report
   `focus-lost` naming the node and a replay to reach it.
3. WHEN several focus-lost nodes exist, THEN the system SHALL list them sorted by node ID, so the
   finding is stable across runs.

### Requirement 9 — Predicate evaluation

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

### Requirement 10 — Shortest replay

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

### Requirement 11 — Findings are plain-language evidence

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

### Requirement 12 — Scope

**User Story:** As the team, we want core to stay inside the product's guardrails, so that we never
overclaim.

#### Acceptance Criteria

1. The system SHALL analyse keyboard focus traversal within one page in one Chromium browser.
2. The system SHALL NOT evaluate screen-reader semantics, iframe contents, multiple browsers, or WCAG
   2.4.11; those are out of scope for the submission.
3. The system SHALL NOT scan an arbitrary URL: it consumes traces, and only the local CLI produces
   them.
4. The system SHALL NOT present a `trap` finding as a WCAG certification failure; findings are a
   bounded keyboard audit.

### Requirement 13 — Property-based evidence

**User Story:** As a reviewer, I want the invariants checked on generated graphs, so that the seven
stub scenarios are not the only cases we trust.

#### Acceptance Criteria

1. WHEN the property suite runs, THEN each property SHALL execute at least 200 runs with fast-check.
2. WHEN a property fails, THEN the system SHALL print the shrinking seed and the minimal counter-
   example graph, so the bug is reproducible from the CI log.
3. The system SHALL cover, at minimum: hash determinism and order sensitivity; SCC equals mutual
   reachability; an escapable loop is never a `trap`; a truncated graph never yields a `trap`; an
   observed qualifying exit beats a `trap`; a `<body>` node does not change a ring's dialog; every
   `trap`'s `replay` reproduces it; `completed.replay` is shortest; bounds and `truncated` agree.
4. The system SHALL keep the seven scenarios in `packages/core/src/stub.test.ts` passing after G-16
   as the real-world regression set; only their import moves from `stub.ts` to the real core object,
   never their assertions.

### Requirement 16 - Independent property suite (AT8)

**User Story:** As a judge reading the Kiro evidence, I want a property suite written separately from
the implementation and its first tests, so that agreement between them is not a single author checking
their own work.

#### Acceptance Criteria

1. WHEN `packages/core/src/kiro-properties.test.ts` runs, THEN each of its properties SHALL execute at
   least 200 fast-check runs.
2. WHEN `scc` is applied to the Tab/Shift+Tab subgraph of any generated graph, THEN the system SHALL
   return exactly the components given by mutual reachability computed independently of `scc.ts`.
3. WHEN a reachable dialog ring has an edge out of it, THEN the system SHALL classify the ring as a
   `trap` if and only if no path of tested keys from it reaches a recovery position (a reachable goal
   node, or an observed page-level Tab boundary: a `<body>` vertex reached by `Tab`/`Shift+Tab` from
   a reachable control outside every dialog), and SHALL report it as an `intentional-loop` if and only
   if it is not a `trap` and the edge is a qualifying exit (`Escape`, or `Enter`/`Space` from a
   `button` or `link`). A qualifying exit into a dead end or into a `<body>` vertex whose only route
   leads back into the ring SHALL NOT save the ring (GOAL.md trap Decision, #108). WHEN the ring
   recovers only through a non-qualifying edge and its qualifying exit can recover only by
   re-entering the ring, THEN the system SHALL return neither a `trap` nor an `intentional-loop`
   for it.
4. IF `truncated` is `true`, THEN the system SHALL NOT return a `trap` for any graph.
5. WHEN `classify` returns a `trap`, THEN an independent walk of its `replay` from `start` SHALL end
   inside the trap's nodes, and no path of any key from them SHALL reach a recovery position. The
   ring containing `start`, the ring the first `Tab` lands in and a bare `<body>` landing SHALL give
   no exemption. Conversely, WHEN a reachable `Tab`/`Shift+Tab` ring with an internal `Tab` edge and
   at least one non-`<body>` control has no such path and the trace is not truncated, THEN
   `classify` SHALL return a `trap` with exactly that ring's nodes, and the set of reported `trap`
   node sets SHALL equal the set of such rings (no trap on an acyclic control or a recoverable ring).
6. WHEN `shortestReplay` is called, THEN it SHALL return `null` if and only if the target is
   unreachable, and otherwise a replay whose length equals the breadth-first distance.
7. WHEN `stateHash` receives signatures that differ only in property insertion order, THEN it SHALL
   return equal IDs; WHEN they differ in any one field, THEN it SHALL return different IDs.
8. IF a property finds a counterexample, THEN the system SHALL record it as a bugfix requirement in
   this spec before the fix, and the fix SHALL carry a regression test.
