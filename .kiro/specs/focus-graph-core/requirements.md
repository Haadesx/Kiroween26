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
decides `truncated`, builds `goalNodes`, post-filters two finding kinds (iframe-only traps and
cross-document focus-lost), and adds inconclusive `focus-lost` disclosures at iframe and shadow-root
boundaries; Requirement 14 and Requirement 15 record those boundaries. The canonical
trap definition is the GOAL.md trap Decision merged with #108 (recovery reachability).

## Glossary

- **ring** — a strongly connected component of the graph restricted to `Tab`/`Shift+Tab` edges: the
  set of focus positions a keyboard user cycles through.
- **recovery position** — a goal node reachable from `start`, or an observed page-level Tab boundary.
- **page-level Tab boundary** — a `<body>` vertex reached by `Tab` or `Shift+Tab` from a reachable
  control that is not `<body>` and is outside every dialog (`inDialog` `null`). It is positive
  evidence of ordinary page navigation on that view. A bare `<body>` landing after a blur, or at
  startup, is not.
- **qualifying exit** — an `Escape` edge, or an `Enter`/`Space` edge whose source is a `button` or
  `link` focus snapshot, leading out of a ring. Since #108 it only labels an `intentional-loop`; it
  never exempts a ring from being a `trap`.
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

**User Story:** As a keyboard user, I want TabQuest to name a trap only when no tested key gets me
back to the page or to my goal, so that I can trust the red room.

These criteria implement the GOAL.md trap Decision merged with #108 (71cc5a9), which supersedes the
earlier "no qualifying exit" Decision. A trap is decided by **recovery reachability**. A qualifying
exit no longer exempts a ring; it only labels an `intentional-loop` (Requirement 5).

#### Acceptance Criteria

1. WHEN a ring reachable from `start` has a `Tab`/`Shift+Tab` edge inside it and at least one
   non-`<body>` node, no path of edges of any key from it reaches a recovery position, and the trace
   is not truncated, THEN the system SHALL report a `trap` whose `nodes` are that component's sorted
   node IDs. Covered by `packages/core/src/trap-soundness.test.ts`, `core.test.ts` and `pbt.test.ts`.
2. The system SHALL treat as recovery positions exactly: (a) a goal node reachable from `start`, and
   (b) an observed page-level Tab boundary, which is a `<body>` vertex reached by a `Tab` or `Shift+Tab` edge from
   a node reachable from `start` whose snapshot is not `<body>` and has `inDialog` `null`. A boundary
   observed on a later page or SPA view counts the same as one on the first page.
3. The system SHALL NOT exempt a ring because it contains `start`, because the first `Tab` from
   `start` lands in it, because a path returns to the initial focus position, or because a key lands
   on a `<body>` vertex that is not a page-level boundary. Covered by `trap-soundness.test.ts`
   ("does not exempt a ring containing the initial focus", "does not exempt a page banner just
   because first Tab enters it", "does not count a return to an initial control whose only path
   leads back into the ring", "does not count Escape to body with the dialog still open as an
   exit").
4. WHEN a ring's only way out is a qualifying exit into a dead end, or into a `<body>` vertex whose
   routes lead only back into the ring, THEN the system SHALL still report a `trap`. WHEN any route of
   any key, qualifying or not, reaches a recovery position, THEN the system SHALL NOT report a `trap`
   for that ring ("accepts a multi-key route to an ordinary page even when its first edge is not a
   qualifying exit").
5. WHEN the trace's `stats.truncated` is true, THEN the system SHALL NOT report any `trap`, because
   missing exit evidence is not proof of no exit (issue #4).
6. WHEN a `trap` is reported, THEN the system SHALL set `container` to the accessible name of the
   enclosing dialog when every non-`<body>` node in the component shares one `inDialog` value, and
   `null` otherwise (a ring of page controls, or a ring mixing two dialog names, has `container`
   `null`).
7. WHEN a `trap` is reported, THEN the system SHALL set `replay` to the shortest key sequence from
   `start` to the first node (in sorted order) of the component. This is an entry path, not a full
   lap, and is `[]` when that node is `start`. Pressing those keys on the live page SHALL land in the
   ring (Requirement 13, property 4).
8. WHEN a `trap` is reported, THEN the system SHALL set `explanation` to a sentence naming the
   dialog (when there is one), the number of controls in the ring and the control names, ending
   "The tested keys offer no route to page-level focus or the goal." (`classify.ts`).
9. Ambiguous body landings are the explorer's decision, not `classify`'s. WHEN a would-be trap can
   reach a `<body>` vertex that has two or more observed incoming `Enter`, `Space` or `Escape`
   routes, and the allowed `Tab` directions were not tested after every such route, THEN the
   explorer SHALL re-classify with `truncated` true and report the run as inconclusive
   (keyboard-explorer Requirement 11.6). Ordinary `Tab`/`Shift+Tab` arrivals on `<body>` do not
   count toward this ambiguity.

### Requirement 5: An escapable modal loop is labelled, not accused

**User Story:** As a reviewer, I want a correctly built modal that cycles focus on purpose to be named
an intentional loop, so that a good modal is never accused and the label is earned.

#### Acceptance Criteria

1. WHEN a ring is not a `trap`, every non-`<body>` node of it shares one `inDialog` value `d`, and an
   edge leaves the ring by a qualifying exit (`Escape` from any node, or `Enter`/`Space` from a
   `button` or `link` snapshot) to a node whose `inDialog` is not `d` (a `<body>` landing included), from which a path that never re-enters
   the ring reaches a page-level Tab boundary or a goal node that is neither `<body>` nor inside `d`,
   THEN the system SHALL report `intentional-loop` with `container` `d`.
2. WHEN every qualifying exit lands on a node still inside `d`, or on `<body>` from which recovery is
   reachable only by re-entering the ring, THEN the system SHALL NOT report
   `intentional-loop` for it. A blur that can recover only by re-entering the ring is never named
   the exit ("names the real Escape exit when an earlier activation only blurs back into the ring").
   A blur to `<body>` is not disqualifying in itself: an `Escape` that lands on `<body>`, from which
   a later `Tab` reaches a recovery position outside the ring without re-entering it, is the named
   exit (Chromium `blur-modal` case of "keeps distinct body origins and escapes %s" in
   `packages/explorer/src/explore.test.ts`).
3. WHEN an `Enter`/`Space` toggle on a `button` inside the dialog only moves to another state of the
   same dialog, THEN the system SHALL NOT count it as an exit ("does not count a button toggle inside
   the same dialog as an exit").
4. WHEN a ring contains `<body>` snapshots while a native `<dialog>` is open, THEN the system SHALL
   ignore those `<body>` nodes when deciding the ring's dialog name (issue #15). Native non-modal
   dialogs do not define a modal scope.
5. WHEN an `intentional-loop` is reported, THEN the system SHALL name the key and the source control
   of the exit in its `explanation`.
6. WHEN a ring can reach a recovery position but has no single dialog name (a page ring, or a ring
   whose non-`<body>` nodes disagree on `inDialog`), or has no qualifying exit that meets 5.1, THEN
   the system SHALL report neither `trap` nor `intentional-loop` for it. Covered by
   `packages/core/src/exits.test.ts`.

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
   `explanation` is "Task completed keyboard-only in N key presses.", with "1 key press" when N
   is 1 (Requirement 11.5).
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
   `replay`, and an `explanation` stating the tested-key scope and how many focus positions were
   reachable, plus a note that arrow keys may be needed when a reached control has role `radio`,
   `tab`, `menuitem`, `menuitemradio`, `menuitemcheckbox` or `option` (GOAL.md trap Decision,
   #108). Covered by `packages/core/src/pbt.test.ts` (Property 8) and `trap-soundness.test.ts`
   ("describes the tested scope for a reached %s widget").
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
   This rule applies only to the finding core returns; the explorer's inconclusive `focus-lost`
   disclosures (Requirement 14.3; keyboard-explorer 11.6 and 11.8) are added after it.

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
5. WHEN an explanation states a count of one with a plain noun, THEN the system SHALL use the
   singular ("1 key press"). The notation "N control(s)" reads correctly at every count and stays
   as it is. (G-68: before this, a one-press goal read "1 key presses" and a `blocked` start with
   no edges read "1 reachable focus positions".)
6. For criteria 1-3 and 5, "colour/shape language" means any of these words, case-insensitive and
   as whole words, outside the accessible names and dialog names the explanation quotes: red,
   green, blue, yellow, orange, purple, violet, pink, gold, golden, black, white, grey, gray, colour,
   color, coloured, colored, circle, square, triangle, diamond, shape, dot, glow, highlighted. A
   "bare node ID" is an explanation equal to one of the graph's node IDs. A node ID quoted inside a
   sentence as the 11.3 fallback is allowed. Covered by `packages/core/src/explanation.test.ts`
   (Property 19, G-68).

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
   reachability; an escapable dialog ring whose exit reaches page-level focus is an `intentional-loop`,
   never a `trap`; a truncated graph never yields a `trap` or `blocked`; a ring that reaches a
   page-level Tab boundary by `Escape`/`Enter`/`Space` is never a `trap`; a `<body>` node does not change a ring's
   dialog; every `trap`'s `replay` lands in its ring; `completed.replay` is shortest;
   `shortestReplay` equals BFS distance; findings are deterministic under edge shuffling. These live
   in `packages/core/src/pbt.test.ts` and `packages/core/src/exits.test.ts`; the trap-soundness
   examples live in `packages/core/src/trap-soundness.test.ts`.
4. The system SHALL keep the seven stub scenarios passing as the regression set; they are now pinned
   as `packages/core/src/scenarios.ts` inputs and `packages/core/src/expected.ts` outputs, asserted
   field by field in `packages/core/src/core.test.ts`. The stub file and `stub.test.ts` no longer
   exist. Graph, SCC and replay baselines stay pinned; the verdicts and explanations follow the
   current trap definition (#108 changed the dead-end Escape scenario to a `trap` and reworded the
   `trap`, `intentional-loop` and `blocked` explanations).

### Requirement 14: Iframe boundaries never yield a trap

**User Story:** As a reviewer, I want focus inside an iframe never reported as a keyboard trap, so
that a limitation of the top-level recorder is not shown as a defect in the page.

#### Acceptance Criteria

1. WHEN `explore` receives a `trap` from core whose every node has focus tag `iframe`, THEN the
   explorer SHALL drop that finding, because the top-level recorder cannot tell two focus positions
   inside one iframe apart (`packages/explorer/src/explore.ts`, `explore`).
2. WHEN a page contains an iframe, THEN the explorer SHALL keep the iframe focus observations in the
   trace (including the `Tab` self-edge on the iframe), and the trace SHALL contain no `trap` for
   them.
3. WHEN a `Tab` or `Shift+Tab` leaves focus on the same element and that element is an iframe or a
   shadow host (`focusBoundary` in `packages/explorer/src/explore.ts`, #109), THEN the explorer SHALL
   stop that walk, set `truncated` to `true` (so core returns no `trap` and no `blocked`, and the CLI
   exits `3` unless another finding blocks), and SHALL add one `focus-lost` finding on that node, with
   `replay` the shortest path to it plus the crossing key, whose explanation begins "Exploration
   stopped at an iframe boundary" or "Exploration stopped at a shadow-root boundary". This
   `focus-lost` is a disclosure that the run is inconclusive, not a claim that focus was lost.
   Covered by "stops at an iframe boundary without calling it a keyboard trap" and "reports
   shadow-blur as inconclusive at the shadow-root boundary" in
   `packages/explorer/src/explore.test.ts`. Retained iframe observations (14.2) do not replace these
   boundary tests.
4. The system SHALL NOT claim to evaluate the contents of an iframe (Requirement 12.2); core itself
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

### Requirement 17 - Direct evidence for the building blocks (G-65, #123)

**User Story:** As a reviewer, I want `shortestReplay`, `scc` and `evaluate` tested on their own, and
every correctness property shown to catch a deliberate bug, so that the suite's green run means
something and the four tasks the G-52 audit left open are closed with evidence.

#### Acceptance Criteria

1. WHEN `shortestReplay` is called twice on the same graph with the same endpoints, THEN the system
   SHALL return equal results (Requirement 10.2).
2. WHEN the edge array of a graph is reordered, THEN `shortestReplay` SHALL return `null` for the
   same targets and replays of the same length for the others. It SHALL return the same keys when
   the target has exactly one shortest key sequence; WHEN several exist, it SHALL return the one a
   breadth-first search finds first when it walks each node's edges in input order (Requirement
   10.2), so a reorder MAY change the keys but never the length.
3. WHEN `scc` runs on an 80-node `Tab` cycle, THEN the system SHALL return exactly one component
   with all 80 node IDs, sorted (Requirement 3.1).
4. WHEN two Tab rings are joined only by `Escape` edges and the graph is restricted to
   `Tab`/`Shift+Tab` edges, THEN `scc` SHALL return the two rings as separate components; WHEN the
   same graph is not restricted, THEN `scc` SHALL merge them (Requirement 3.2). A node on no cycle
   SHALL be its own component (Requirement 3.3).
5. WHEN `evaluate` gets an empty `all`, THEN it SHALL return `true`; an empty `any` SHALL return
   `false`; `focused` SHALL return `true` only when both role and name are exactly equal; WHEN
   evaluation reaches an invalid `urlMatches` pattern, also inside `all` or `any`, THEN it SHALL
   throw a `SyntaxError` naming the pattern (Requirement 9). `all` and `any` short-circuit, so a
   pattern after a child that already decides the result is not compiled by core. The guarantee
   that every pattern in a task file is checked at load belongs to the CLI (`validatePredicate` in
   `packages/cli/src/traces.ts`). Every shipped explore path goes through it: `explore()` is called
   only from `packages/cli/src/engine.ts`, and `scripts/explore-task.mjs` (golden.yml) and the
   Action run the CLI (found by this work, G-65).
6. WHEN `evaluate` combines predicates, THEN `all` and `any` SHALL be invariant to child order,
   SHALL distribute over concatenation (`all(xs ++ ys)` is `all(xs) && all(ys)`, `any(xs ++ ys)` is
   `any(xs) || any(ys)`), a one-child `all` or `any` SHALL equal its child, and the predicate SHALL be
   left unchanged (Requirement 9.4, 9.5).
7. WHEN the suite is reviewed, THEN each of Properties 1-18 SHALL fail on at least one deliberate
   mutant of the code it covers, and the mutants, the tests that failed and the restore SHALL be
   recorded in this spec.

### Requirement 18 - The schema mirrors the frozen contract (G-77, #176, #123)

**User Story:** As a maintainer of the frozen `Trace` contract, I want a test that fails when
`packages/core/schema/trace.v1.json` and `packages/core/src/types.ts` disagree, so that the schema's
title ("mirrors packages/core/src/types.ts Trace") stays true and `pnpm check:schema` checks the
contract rather than whatever the schema happens to say.

#### Acceptance Criteria

1. The schema's `properties` for each fixed-shape object (`Trace`, `TaskSpec`, `ExploreBounds`,
   `FocusSnapshot`, its `rect`, `DomSignature`, a `nodes` entry, `Edge`, a `steps` entry, `Finding`,
   `stats`, and each `Predicate` variant) SHALL list exactly the fields of the matching contract
   type, and its `required` SHALL list exactly the fields the contract does not mark optional.
2. WHEN a contract type gains a field, loses one or makes one optional, THEN `pnpm --filter
   @tabquest/core typecheck` SHALL fail; WHEN the schema's field lists differ from the contract,
   THEN `pnpm --filter @tabquest/core test` SHALL fail.
3. A schema field SHALL accept `null` if and only if the contract type of that field includes
   `null`.
4. The schema's value sets for `Key`, `FindingKind`, the `Predicate` `type` tags, `schema` and
   `engine` SHALL equal the contract's literal unions.
5. WHEN a trace is built to the contract and the schema-only constraints of 18.7, with its
   findings returned by `classify` on that trace's own graph (either value of `truncated`), THEN
   the schema SHALL accept it.
6. WHEN one required field of any fixed-shape object in an accepted trace is removed, or one
   unknown field is added to such an object, THEN the schema SHALL reject the trace.
7. The constraints the schema adds that the contract cannot express SHALL be listed in the design
   (Schema-only constraints), and each SHALL be shown to reject a violating value, so the list
   cannot go stale.
8. `packages/core/src/types.ts` SHALL NOT be edited by this work. Drift that the test finds SHALL be
   reported on #176 and fixed in the schema, or, if the contract itself is wrong, raised as a
   GOAL.md Decision.
### Requirement 19 - Core re-classifies the committed golden traces (G-78, #178)

**User Story:** As a judge watching the replay, I want every pull request to check the committed
golden traces against the current classifier, so that the findings the web app shows are still the
verdicts core gives for those graphs. A classifier change that alters them must fail before merge,
not after `golden.yml` re-records them on `dev`.

Context: `packages/explorer/test/acceptance/check-traces.mjs` asserts AT1-AT3 on the recorded
`findings` fields of fresh recordings inside `golden.yml`, after merge. It never runs core. The web
app never re-classifies (haunted-ui guardrail), so it shows whatever the committed files say.

#### Acceptance Criteria

1. WHEN the core suite runs, THEN it SHALL load `traces/golden/cursed-checkout.trace.json`,
   `traces/golden/haunted-settings.trace.json` and `traces/golden/cursed-checkout-fixed.trace.json`,
   and SHALL fail if one is missing or does not parse.
2. WHEN a golden trace is loaded, THEN the test SHALL derive its start node from the recorded
   findings, because the trace format records none. The start is the unique node `s` such that, for
   every recorded finding other than `focus-lost`: walking the finding's `replay` from `s` along the
   trace's edges ends on one of the finding's nodes; that replay is as long as
   `shortestReplay(graph, s, end)`; and a `blocked` finding's node is `s` (Requirement 8.1). IF no
   node or more than one node qualifies, THEN the test SHALL fail. The web app's `findStartNode`
   uses a different rule (the source of the edge that recorded step 1). The test does not depend on it.
3. WHEN core classifies a golden graph from that start, with the recorded `completed` nodes as the
   goal set and the recorded `stats.truncated`, THEN every recorded finding other than `focus-lost`
   SHALL equal one of core's findings in `kind`, `nodes`, `container` and `replay`, and its recorded
   `explanation` SHALL start with core's explanation. The explorer may append a reverse-ring note
   to a `trap` or `intentional-loop` (keyboard-explorer Requirement 2.2). A trace records neither
   its goal nodes nor the page text that `textVisible` reads, so the recorded `completed` nodes
   stand in for the goal set. A verdict that depends on another goal node is outside this check.
4. WHEN the same classification is compared with the recorded findings, THEN the set of
   (`kind`, `container`) pairs of core's findings other than `focus-lost` SHALL equal the set of the
   recorded ones. Core may return more rings for a recorded pair, because the explorer folds one
   dialog seen in several macro states into the finding with the shortest replay
   (keyboard-explorer Requirement 11.4). The explorer also narrows `focus-lost` to same-document
   losses (keyboard-explorer Requirement 11.5), so core's `focus-lost` is not compared.
5. WHEN core classifies `cursed-checkout` (AT1), THEN the trace SHALL not be truncated, and core
   SHALL return at least one `trap`, every `trap` SHALL have container `Join the Coven`, the
   shortest `trap` replay SHALL be at most 15 keys, and core SHALL return one `blocked` and no
   `completed`. AT1's "exactly one trap" and its 90 s limit belong to the explorer (Requirement
   11.4 there) and to `check-traces.mjs`.
6. WHEN core classifies `haunted-settings` (AT2), THEN the trace SHALL not be truncated, and core
   SHALL return no `trap`, at least one `intentional-loop` and one `completed`.
7. WHEN core classifies `cursed-checkout-fixed` (AT3), THEN the trace SHALL not be truncated, and
   core SHALL return no `trap`, no `blocked` and one `completed`.
8. WHEN the edge array of a golden trace is reordered, THEN core's findings other than `focus-lost`
   SHALL keep the same kinds, node sets, containers and replay lengths. The keys of a tied replay
   may change (Requirement 17.2).
9. WHEN the suite is reviewed, THEN Properties 22 and 23 SHALL each fail on at least one deliberate
   mutant of `classify.ts`, and the mutants and the failing tests SHALL be recorded in this spec.
