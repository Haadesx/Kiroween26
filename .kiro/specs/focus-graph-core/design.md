# Design Document

## Overview

`packages/core` is a pure function from a `Trace` to a list of `Finding`s. Nothing in it opens a
browser, reads a clock or depends on iteration order: the same trace must produce byte-identical
findings (AT4), and every finding must carry a `replay` that the CLI can re-press on a live page to
reproduce it.

The implementation replaces `stub.ts` without changing the contract. `packages/core/src/types.ts`
stays frozen; `packages/core/src/index.ts` is the switch point and keeps exporting `core: CoreApi`
(G-16). The seven scenarios in `packages/core/src/stub.test.ts` are the accepted semantics — they are
the regression set, and they must pass unchanged after the swap.

Module split (all under `packages/core/src/`):

| File | Exports | Requirement |
|---|---|---|
| `stateHash.ts` | `stateHash(sig)` | 1 |
| `graph.ts` | `buildGraph(nodes, edges)` | 2 |
| `scc.ts` | `scc(g)` | 3 |
| `classify.ts` | `classify(...)` | 4–6, 8, 11 |
| `predicate.ts` | `evaluate(p, ctx)` | 9 |
| `replayPlan.ts` | `shortestReplay(g, from, to)`, internal BFS used by `classify` | 7, 10 |
| `core.ts` | `const core: CoreApi = { … }` | all |

## Architecture

```mermaid
flowchart TD
  T["Trace (from explorer, schema-valid)"] --> BH["buildGraph(nodes, edges)"]
  T --> SS["stateHash(DomSignature)"]
  SS --> MAC["macros / NodeId = MacroId#focusIndex"]

  BH --> G["Graph { out: Map<NodeId, Edge[]>, nodes: Set }"]
  G --> TAB["restrict to Tab | Shift+Tab"]
  TAB --> SCC["scc() → rings"]
  G --> TOP["topRing = ring containing first Tab from start"]
  SCC --> CL["classify(g, start, goalNodes, nodes, truncated)"]
  G --> CL
  TOP --> CL
  G --> SR["shortestReplay(g, from, to) → Key[] | null"]
  SR --> CL
  CL --> F["Finding[] (trap | intentional-loop | blocked | completed | focus-lost)"]

  P["Predicate (TaskSpec.goal)"] --> EV["evaluate(p, ctx)"]
  CTX["PredicateContext { url, visibleText, focus }"] --> EV
  EV --> GN["goalNodes (computed by the caller / explorer)"]
  GN --> CL
```

Order of work inside `classify`, which the requirements pin:

1. reachability from `start` (BFS over all keys);
2. rings = SCC over `Tab`/`Shift+Tab` only — using all keys would merge a dialog with its opener
   through the `Escape` edge and destroy the very loop AT2 must identify;
3. the top-level ring = the ring containing the target of the first `Tab` edge from `start`;
4. per reachable ring: compute internal Tab edges, leaving edges of all keys, the dialog name
   (`<body>` vertices abstain, #15), the qualifying exit, and the closure check against
   `start`/top ring/goal;
5. trap ⇐ no qualifying exit ∧ not truncated ∧ not the top-level ring ∧ ring ∌ start ∧ closure
   misses start/top ring/goal;
6. `completed` (shortest goal replay) or `blocked`;
7. `focus-lost` for `<body>` arrivals across a macro change.

## Components and Interfaces

`CoreApi` (verbatim from the frozen contract — do not restate or extend it in code):

```ts
export interface CoreApi {
  stateHash(sig: DomSignature): MacroId;
  buildGraph(nodes: Trace['nodes'], edges: Edge[]): Graph;
  scc(g: Graph): NodeId[][];
  classify(
    g: Graph,
    start: NodeId,
    goalNodes: Set<NodeId>,
    nodes: Trace['nodes'],
    truncated: boolean,
  ): Finding[];
  evaluate(p: Predicate, ctx: PredicateContext): boolean;
  shortestReplay(g: Graph, from: NodeId, to: NodeId): Key[] | null;
}

export interface Graph {
  out: Map<NodeId, Edge[]>;
  nodes: Set<NodeId>;
}
```

Internal seams worth naming in review:

- `classify` receives `truncated` as an argument and never reads `Trace.stats`; the explorer passes
  `trace.stats.truncated`. Bounds therefore stay the explorer's business (Requirement 6.4).
- `classify` builds the Tab-only graph by filtering adjacency, keeping `nodes` identical, so ring
  node IDs are valid keys into the original graph.
- `replayPlan.ts` exports one BFS (`visited: Map<NodeId, { prev, key }>`) used by both
  `shortestReplay` and `classify`'s replay/closures; there is one traversal order in the package.
- `core.ts` is a plain object literal; no class, no state, no module-level cache.

## Data Models

The data model is `packages/core/src/types.ts` (`Trace`, `Finding`, `FocusSnapshot`,
`DomSignature`, `Edge`, `Graph`, `ExploreBounds`, `Predicate`) and its JSON mirror
`packages/core/schema/trace.v1.json`. This document does not restate them, and neither may the
implementation: import the types, never copy the fields.

Two derived conventions the implementation must honour:

- `NodeId` = `${MacroId}#${focusIndex}`, so a dialog's nodes in another macro are never a literal
  subset of the page's node set. Ring comparisons are ring-to-ring (Requirement 4.7).
- `stateHash` keeps the stub's wire format — `JSON.stringify([url, openDialogs, expanded,
  focusableHash])` then FNV-1a 32-bit, 8 lower-case hex characters — so traces and golden traces
  recorded before G-16 are still interpretable. Canonical vectors to lock in a test:
  `/cursed-checkout/ | [] | [] | ""` → `48ec060c`; `/cursed-checkout/ | ["Join the Coven"] | [] |
  "abc123"` → `57ffcde0`; `["a","b"]` and `["b","a"]` in `openDialogs` → `d7486e7f` and
  `63fd9dd7` (order matters).

## Correctness Properties

Each property is written to be lifted straight into fast-check (`fc.assert(..., { numRuns: 200 })`
or more). Generators: random digraphs of 1–12 nodes and 1–40 edges labelled with the five `Key`s;
random `FocusSnapshot`s with `inDialog ∈ {null, "A", "B"}` and `isBody` sometimes true; random
`DomSignature`s with 0–3 dialog/expanded names.

**Property 1 — Hash determinism and order sensitivity.** For all `DomSignature` pairs `s`, `t`: if
`s` and `t` are field-for-field equal then `stateHash(s) === stateHash(t)`; if `s` and `t` differ in
any field, or hold the same `openDialogs`/`expanded` names in a different order, then
`stateHash(s) !== stateHash(t)`. The result always matches `/^[0-9a-f]{8}$/`.

**Property 2 — SCC is mutual reachability.** For all random directed graphs `G` and all nodes `u`,
`v`: `u` and `v` are in the same component of `scc(G)` if and only if `v` is reachable from `u` and
`u` is reachable from `v` by brute-force BFS. Every node of `G` appears in exactly one component, each
component is sorted, and the *partition* (not the component order, which follows Tarjan's discovery
order) is invariant under a shuffled edge order.

**Property 3 — An escapable loop is never a trap.** For all graphs where a ring's non-`<body>` nodes
share one `inDialog` value and the graph has an `Escape` edge (or an `Enter`/`Space` edge out of a
`button`/`link`) leaving that ring: `classify` never returns a `trap` for those nodes, and it returns
`intentional-loop` whenever the goal is unsatisfied.

**Property 4 — Every trap's replay reaches the ring.** For all graphs and all `trap` findings `f`:
pressing `f.replay` from `start` on the graph lands on a node of `f.nodes`, and `f.replay` is a
shortest such sequence. It is an *entry* replay, not a lap: entry is enough, because a shortest path
to a ring ends the moment it arrives (the stub's `['Tab', 'Enter']` lands on the first dialog control
and never walks the ring).

**Property 5 — Truncation is never a verdict.** For all graphs and any goal set, if `truncated` is
true then the result contains no `trap` and no `blocked` finding; only `intentional-loop`,
`completed` (when a goal is reachable) and `focus-lost` may appear. This is issue #4's first
regression.

**Property 6 — An observed qualifying exit beats a trap.** For all graphs where a ring has a
qualifying exit to any macro — including a dead-end macro from which neither the top-level ring nor
the goal is reachable — `classify` contains no `trap` for that ring. This is issue #4's second
regression.

**Property 7 — `<body>` does not vote on `inDialog`.** For all graphs where a ring's non-`<body>`
nodes share `inDialog = d` and `<body>` nodes sit in the same ring: the `intentional-loop` finding's
`container` is `d`, and the ring is never a `trap` when a qualifying exit exists. This is issue #15's
regression, taken from the real Chromium observation in that issue.

**Property 8 — Completion is a shortest path.** For all graphs and reachable goal sets: if any goal
node is reachable, exactly one `completed` finding is returned, its `replay` is a valid path from
`start` to its own `nodes[0]`, no path from `start` to any reachable goal is shorter than it, and
`evaluate(goal, ctxAt(goalNode))` is what selected it. If none is reachable and the graph is not
truncated, exactly one `blocked` finding appears instead.

**Property 9 — `shortestReplay` agrees with BFS distance.** For all graphs and node pairs: the
returned key sequence is a real path, its length equals the brute-force BFS distance, it is empty when
`from === to` and `null` when `to` is unreachable. Determinism: two calls on the same graph return
identical arrays, and shuffling the edge input order does not change the length.

**Property 10 — Findings are deterministic and well-formed.** For all graphs: two calls with the same
arguments produce equal `Finding[]` (deep equality, order included), and a shuffled edge array
produces the same verdicts up to finding order and the choice among equally short replays (compare
kind, container, sorted `nodes` and replay length, as the parity suite does). Every finding has
`kind ∈ FindingKind`, a non-empty `explanation` that mentions no colour, and `nodes` that all exist
in the graph or the `nodes` record. Ring findings precede `completed`/`blocked`, which precede
`focus-lost`.

**Property 11 - Rings are the Tab/Shift+Tab SCCs (Kiro-authored, AT8).** For all random digraphs
whose edges carry any of the five `Key`s, restrict the edge set to `Tab` and `Shift+Tab`. Two nodes
are in the same component of `scc` over that subgraph if and only if each reaches the other in that
subgraph, with reachability computed by an independent per-node depth-first walk. Edges of
`Enter`, `Space` and `Escape` never merge components.

**Property 12 - Recovery decides the trap; a qualifying exit only labels the loop (AT8).** For all
dialog rings of 2-5 controls (all in one `inDialog`, optionally with a `<body>` vertex) with one exit
edge (`Escape`, `Enter` or `Space`, from a `button`, `link` or `textbox`) whose target is an
out-of-modal control on a page with an observed Tab boundary, a goal control outside the dialog on a
page with no observed boundary, a dead end, or a `<body>` vertex whose only `Tab` leads back into the
ring: `classify` returns a `trap` for the ring, with `container` equal to the dialog, exactly when
the target cannot reach a recovery position (dead end, blur-back), and an `intentional-loop` exactly
when the target can recover and the exit qualifies. Controls: the shared escapable-ring generator
gives an `intentional-loop` and no `trap`; a qualifying exit from a `button` into a dead end no
longer saves an otherwise exit-less ring (the rule this property asserted before #108). Re-entry
case: a dialog ring whose qualifying exit lands on a `<body>` vertex whose only `Tab` leads back into
the ring, plus a separate `Enter` from a `textbox` in the ring to an out-of-modal control with an
observed Tab boundary, gives neither a `trap` (the ring recovers) nor an `intentional-loop` (the named
exit only recovers by re-entering the ring and taking the other edge).

**Property 13 - Truncation never yields a trap, even on trap-shaped graphs (AT8).** For all random
graphs and all goal sets, and for all exit-less dialog rings, `classify(..., truncated = true)`
contains no `trap`. The same graph with `truncated = false` is the control: the exit-less ring is a
trap there.

**Property 14 - Traps are exactly the reachable rings with no route to recovery (AT8).** It ranges
over all random graphs with unique `(from, key)` edges, with `truncated = false`. Recovery positions are computed
independently of `classify.ts`: reachable goal nodes, plus `<body>` vertices reached by
`Tab`/`Shift+Tab` from a reachable control outside every dialog. *Soundness:* for every `trap`
finding `f`, an independent walker following `f.replay` from `start` ends on a node in `f.nodes`, no
node of `f.nodes` reaches a recovery position by any key, and every non-body node's `inDialog` equals
`f.container` when it is not `null`. There is no exemption for `start`, the first `Tab` or the
initial ring. *Completeness:* every reachable Tab/Shift+Tab ring (found by brute-force mutual
reachability) with an internal `Tab` edge and a non-body control, from which no key reaches a
recovery position, is a reported `trap` with exactly those nodes. *Equality:* the set of reported
`trap` node sets equals the set of those rings, compared in both directions, so a trap on an acyclic
control or on a recoverable ring fails the property. The generator must produce at
least one trap overall, so the property cannot pass vacuously.

**Property 15 - `shortestReplay` is minimal and exact (AT8).** For all random graphs and node pairs
(including a node absent from the graph): `shortestReplay` is `null` exactly when an independent
breadth-first search over the edge list cannot reach `to`; otherwise its length equals that search's
distance, and replaying its keys over the edges from `from` ends at `to`. `from === to` gives `[]`.

**Property 16 - `stateHash` ignores object key order and sees every field (AT8).** For all
`DomSignature`s: building the same signature with its four properties inserted in any order gives the
same `MacroId`; changing exactly one field to a different value gives a different `MacroId`.
## Error Handling

- School of thought: never invent data to avoid a throw. A missing `nodes[id]` in `classify` is a
  malformed trace — label it by ID, do not crash; a `null` adjacency entry is a bug in the caller and
  surfaces as a TypeError with the graph in the stack.
- `evaluate` with an invalid `urlMatches` pattern throws: a typo in a task file must fail loudly at
  load, not silently never match. `RegExp` construction happens per call; the message includes the
  pattern.
- `buildGraph` accepts edges whose endpoints are absent from `nodes` (the explorer may probe a state
  it then drops) and adds them to `Graph.nodes`; `classify` skips components it cannot reach, so a
  partial trace yields fewer findings, never a crash.
- No `console` output anywhere in the package, and no `process.exit`: exit codes belong to
  `packages/cli/src/bin.ts` (0 clean, 1 traps/blocked, 2 error).

## Testing Strategy

1. **Regression set first.** `packages/core/src/stub.test.ts` stays unchanged and green: trap with
   container "Join the Coven" and replay `['Tab','Enter']`; escapable dialog → `intentional-loop`;
   truncated → no `trap`; observed `Escape` to a dead-end macro → `intentional-loop`; native dialog
   ring through `<body>` → `intentional-loop` with container "Familiar"; `completed` replay
   `['Tab','Enter','Tab']`; `stateHash` deterministic plus `all`/`textVisible`/`urlMatches`.
2. **Unit tests** per module: hand-built graphs for each requirement in `requirements.md`, one test
   per acceptance criterion that is not covered by a property.
3. **Properties 1–10** in `packages/core/src/*.pbt.test.ts` with `numRuns: 200` minimum, generators
   above, and `seed` printed on failure (`fc.configureGlobal({ numRuns: 200, verbose: true })`).
   Property 2 compares against a brute-force reachability matrix, not against a second SCC
   implementation.
4. **Fixture traces.** Classify `traces/sample/cursed.sample.trace.json` (schema-valid, hand-written)
   and the golden traces once CI records them (G-23): cursed → exactly one `trap` with container
   "Join the Coven", `?fixed=1` → `completed` with zero traps, haunted-settings → `intentional-loop`
   and zero traps (AT1–AT3).
5. **Determinism.** Classify the same trace five times and deep-compare the JSON (AT4); shuffle the
   `edges` array and assert identical findings (ordering independence).
6. **Coverage of the pass/fail boundary.** Every property is written so that the stub fails at least
   one mutant of it: e.g. drop the `truncated` guard, drop the `<body>` filter, or use all-key SCCs —
   each mutation must break a named property. A property that no mutation can break is not a test.
