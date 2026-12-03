# Design Document

## Overview

`packages/core` is a pure function from a `Trace` to a list of `Finding`s. Nothing in it opens a
browser, reads a clock or depends on iteration order: the same trace must produce byte-identical
findings (AT4), and every finding must carry a `replay` that the CLI can re-press on a live page to
reproduce it.

The implementation replaced `stub.ts` without changing the contract (G-15 wrote it, G-16 switched it
in and deleted the stub). `packages/core/src/types.ts` stays frozen; `packages/core/src/index.ts` is
the switch point and exports `core: CoreApi = kiroCore`. The seven stub scenarios are pinned in
`scenarios.ts` (inputs) and `expected.ts` (outputs) and asserted by `core.test.ts`.

Module split (all under `packages/core/src/`):

| File | Exports | Requirement |
|---|---|---|
| `stateHash.ts` | `stateHash(sig)` | 1 |
| `graph.ts` | `buildGraph(nodes, edges)` | 2 |
| `scc.ts` | `scc(g)` | 3 |
| `classify.ts` | `classify(...)` | 4–6, 8, 11 |
| `predicate.ts` | `evaluate(p, ctx)` | 9 |
| `replayPlan.ts` | `bfsFrom(g, from)`, `shortestReplay(g, from, to)` | 7, 10 |
| `core.ts` | `const kiroCore: CoreApi = { … }` | all |
| `scenarios.ts`, `expected.ts`, `test-arbitraries.ts` | test-only fixtures and fast-check generators | 13 |

Outside core, `packages/explorer/src/explore.ts` calls `core.classify` and then post-filters
`focus-lost` and iframe-only `trap` findings (Requirements 8.4 and 14), folds duplicate dialog rings,
and builds `goalNodes` (Requirement 7.3).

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
3. page-level Tab boundaries = `<body>` vertices reached by `Tab`/`Shift+Tab` from a reachable
   control that is not `<body>` and has `inDialog` `null`; recovery positions = those boundaries plus
   the reachable goal nodes. `canRecover` is the reverse all-key closure of the recovery positions
   (GOAL.md trap Decision, #108);
4. per reachable ring (skipped when it has no internal Tab edge or holds only `<body>` vertices):
   the dialog name (`<body>` vertices abstain, #15) and `escapes = canRecover.has(ring[0])`;
5. trap ⇔ not truncated ∧ ¬escapes. There is no exemption for `start`, the first `Tab`, the initial
   ring or a qualifying exit;
6. `intentional-loop` ⇔ escapes ∧ a single dialog name `d` ∧ a qualifying exit (`Escape`, or
   `Enter`/`Space` from a `button`/`link`) to a node with `inDialog ≠ d` that is in `canRecover` and,
   without re-entering the ring, reaches a boundary or a non-`<body>` goal outside `d`
   (`recoversOutside`). Any other recoverable ring yields no finding;7. `completed` (shortest goal replay, goals sorted so ties break by node ID) or, only when not
   truncated, `blocked`;
8. `focus-lost` for reachable `<body>` nodes entered from another macro; the explorer narrows it to
   same-document losses from a focused control (Requirement 8.4).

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
- `replayPlan.ts` exports one BFS (`bfsFrom`, parents `Map<NodeId, { prev, key } | null>`) used by
  both `shortestReplay` and `classify`'s reachability/closures; there is one traversal order in the
  package.
- `core.ts` is a plain object literal named `kiroCore`; no class, no state, no module-level cache.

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
`u` is reachable from `v` by brute-force BFS. Every node of `G` appears in exactly one component and
each component is sorted. (The shuffled-edge partition invariance in the original text is not tested
for `scc` alone; edge-shuffle independence is tested at `classify` level, Property 10.)

**Property 3 — An escapable dialog ring is an intentional loop, never a trap.** For all dialog rings
whose non-`<body>` nodes share one `inDialog` value, with an `Escape` edge from a ring node to an
out-of-modal control whose `Tab` reaches `<body>` (a page-level boundary): `classify` never returns
a `trap` for those nodes, and it returns `intentional-loop` with that dialog as `container`
(`escapableRingArb`, `pbt.test.ts`).

**Property 4 — Every trap's replay reaches the ring.** For all graphs and all `trap` findings `f`:
pressing `f.replay` from `start` on the graph lands on a node of `f.nodes`. In the implementation the
replay is `shortestReplay(start, f.nodes[0])`, the entry path to the first sorted node, not a lap
(the test pins `['Tab', 'Enter']` for the generated trap ring). The test asserts the landing, not
that the length is minimal.

**Property 5 — Truncation is never a verdict.** For all graphs and any goal set, if `truncated` is
true then the result contains no `trap` and no `blocked` finding; `intentional-loop`, `completed`
(when a goal is reachable) and `focus-lost` may still appear. This is issue #4's first regression.

**Property 6 — A route to page-level focus beats a trap.** For all page rings of 1-3 controls with an
`Escape`, `Enter` or `Space` edge to a control whose `Tab` returns to the page, so that a page-level
Tab boundary is reachable: `classify` contains no `trap` for that ring (`exits.test.ts`). Before #108
this property said any observed qualifying exit beats a trap, even into a dead end. That rule is
retired: a qualifying exit into a dead end is now a `trap` (Requirement 4.4,
`trap-soundness.test.ts`), and #108 removed the #4 dead-end regression from `pbt.test.ts`.

**Property 7 — `<body>` does not vote on `inDialog`.** For all graphs where a ring's non-`<body>`
nodes share `inDialog = d` and `<body>` nodes sit in the same ring: the `intentional-loop` finding's
`container` is `d`, and the ring is never a `trap` when its exit reaches page-level focus. This is issue #15's
regression, taken from the real Chromium observation in that issue.

**Property 8 — Completion is a shortest path.** For all graphs and reachable goal sets: if any goal
node is reachable, exactly one `completed` finding is returned, its `replay` is a valid path from
`start` to its own `nodes[0]`, and its length equals the BFS distance to the nearest reachable goal.
`classify` takes `goalNodes` as an argument and never calls `evaluate`; the explorer decides which
nodes are goals. If none is reachable and the graph is not truncated, exactly one `blocked` finding
appears instead.

**Property 9 — `shortestReplay` agrees with BFS distance.** For all graphs and node pairs: the
returned key sequence is a real path, its length equals the brute-force BFS distance, it is empty when
`from === to` and `null` when `to` is unreachable. Determinism follows from the single BFS with
adjacency in input order; repeated calls and edge reorders are tested by Property 17 (G-65).

**Property 10 — Findings are deterministic and well-formed.** For all graphs: two calls with the same
arguments produce equal `Finding[]` (deep equality, order included), and a shuffled edge array
produces the same verdicts up to finding order and the choice among equally short replays (compare
kind, container, sorted `nodes` and replay length, as `canonical()` in `pbt.test.ts` does; that test
is titled "Property 7 (design Property 10)"). The implementation emits rings first, then
`completed`/`blocked`, then `focus-lost`. The text of each explanation is Property 19 (G-68). A
second case (G-65) shuffles
the edges of an escapable dialog ring that also has two decoy leaving edges, a non-qualifying
`Enter` from a textbox and a qualifying `Space` into a dead end, and requires the same
`intentional-loop` for every order.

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

**Property 17 - `shortestReplay` is repeatable, and edge order only breaks ties (G-65).** For all
random graphs with unique `(from, key)` edges, all node pairs and all permutations of the edge array:
two calls on the same graph return equal results; on the permuted graph the result is `null` exactly
when it was `null` before, otherwise it has the same length and is one of the target's shortest key
sequences, which an independent enumeration over the edge list lists. When that enumeration finds
exactly one shortest key sequence, the permuted graph returns those same keys. The tie rule of
Requirement 10.2 is pinned by an example: in a diamond where `Tab, Tab` and `Enter, Tab` both reach
the target, the edge listed first wins, and reversing the edge array flips the answer.

**Property 18 - `evaluate` obeys the `all`/`any` laws (G-65).** For all predicate lists `xs`, `ys`
and contexts: `all` and `any` give the same result for any permutation of their children;
`all(xs ++ ys)` equals `all(xs) && all(ys)` and `any(xs ++ ys)` equals `any(xs) || any(ys)`;
`all([p])` and `any([p])` equal `p`; and the predicate deep-equals a copy taken before the call.
Together with the identities `all([]) = true` and `any([]) = false` (unit tests), these laws fix the
meaning of every nested combination from the leaves.

**Property 19 - Every explanation is a sentence that names what it claims (G-68).** For all
graphs, including graphs where some edge endpoints have no entry in `nodes`, and for both values
of `truncated`, `classify` does not throw, and every finding's `explanation`:
(a) is non-empty, starts with an upper-case letter and ends with `.`;
(b) is not equal to any node ID;
(c) after the quoted accessible names and dialog names are removed, contains no word from the
Requirement 11.6 list;
(d) for `trap`, names every ring node in component order, as `'<name or tag>' <role or tag>` when
the node has a snapshot, and as the node ID when it has none (11.1, 11.3), and names the dialog
when `container` is set;
(e) for `intentional-loop`, names the dialog and one of the tested keys;
(f) for `completed`, equals `Task completed keyboard-only in N key press.` when the replay has one
key, and `... N key presses.` otherwise, where N is the replay length (7.1, 11.5);
(g) for `blocked`, begins `The goal was never reached with the tested keys (N reachable focus
positions).`, with `position` when N is 1, where N is the number of nodes reachable from `start`
over every key (8.1, 11.5).
The generator mixes dense Tab-weighted random graphs, with snapshots dropped at random, with the
trap and escapable-ring shapes from `test-arbitraries.ts`, so that every finding kind occurs.
The test asserts after each run that each of the five kinds was produced at least once, so the
property cannot pass by never seeing a kind.

**Schema parity (G-77, Requirement 18).** `packages/core/src/schema-parity.test.ts` declares, for
each fixed-shape contract object, a literal map from field name to `true` (required, never `null`)
or `'nullable'` (required, may be `null`), checked with `satisfies Shape<T>`, where
`Shape<T> = { [K in keyof T]-?: {} extends Pick<T, K> ? 'optional' : null extends T[K] ? 'nullable' : true }`.
`satisfies` rejects a missing key and an excess key, and a field the contract makes optional
needs the value `'optional'`, which no map uses, so all three kinds of contract drift fail
`tsc` (18.2). The test then compares each map with the schema: `properties` keys equal the map's
keys, `required` equals them too, and the field's sub-schema accepts `null` exactly when the map
says `'nullable'` (18.1, 18.3). Literal unions use `satisfies Record<Union, true>` the same way and
are compared with the schema's `enum` or `const` (18.4). The schema is read with `readFileSync`
(it sits outside the package's `rootDir`) and compiled with the options `scripts/validate-traces.mjs`
uses, so the test checks the same validator CI runs.

**Property 20 - Contract-shaped traces and core's own findings are schema-valid (G-77).** For all
traces generated to the contract and the schema-only constraints below (one or two macros with
IDs of hex digits, node IDs `<macro>#<index>`, focus snapshots with `null` and non-`null` `role`,
`inDialog` and `rect`, edges and steps over those nodes, every `Key`, every `Predicate` shape
nested up to two levels; graphs from Property 19's `sparseSnapshotGraphArb`, now shared in
`test-arbitraries.ts`, and the ring shapes), and for both values of `truncated`, the trace whose `findings` are what
`classify` returns on its own graph is accepted by the schema (18.5). The generator records which
finding kinds occurred, and the test asserts after the run that `trap`, `intentional-loop`,
`completed` and `blocked` each occurred at least once (`focus-lost` needs a body node reached from
a focused control; it is asserted too).

**Property 21 - The schema rejects a missing or an unknown field at every level (G-77).** For all
traces from Property 20 and every fixed-shape object inside them (the trace itself, `task`,
`bounds`, `goal` and nested predicates, each `nodes` entry, its `focus` and non-`null` `rect`, each
`macros` entry, each edge, step and finding, `stats`), deleting any one of the object's fields, or
adding the field `__extra`, makes the schema reject the trace (18.6). The test tries every field of
every such object, one mutation at a time, and asserts afterwards that the walk reached each kind
of object, including a non-`null` `rect`, a `macros` entry and a nested predicate. The `nodes` and `macros`
records themselves are open maps and are not mutated.

**Schema-only constraints (Requirement 18.7).** The schema is stricter than the contract in
exactly these places, each pinned by an example that the schema rejects:
1. `task.id` matches `^[a-z0-9-]+$`.
2. `task.keys` has at least one key and no duplicates.
3. Each `bounds` field is an integer of at least 1.
4. `recordedAt` starts with `YYYY-MM-DDTHH:MM:SS`.
5. Each `nodes` key matches `^[^#]+#[0-9]+$` (the `NodeId` comment in the contract).
6. `steps[].i` is an integer of at least 1, and `steps[].t` is at least 0.
7. `findings[].explanation` is not empty (Property 19 shows core never returns an empty one).
8. `stats.macroStates`, `stats.nodes` and `stats.presses` are integers of at least 0, and
   `stats.ms` is at least 0.
JSON cannot carry `NaN` or `Infinity`, so the contract's `number` fields are finite in any trace
file; the generator uses finite numbers only.
**Property 22 - The committed goldens hold core's own verdicts (G-78).** For each of the three
golden traces: exactly one node satisfies the start rule of Requirement 19.2. Classifying the
recorded graph from it, with the recorded `completed` nodes as goals and the recorded `truncated`
flag, gives findings that contain every recorded non-`focus-lost` finding (kind, nodes,
container, replay, explanation prefix) and that have the same (kind, container) pairs (19.3,
19.4). Core's own findings meet AT1, AT2 or AT3 (19.5-19.7). This is a fixed check over three
real recorded graphs, not a generated one. It is the only place where the classifier meets graphs
recorded by Playwright from the fixtures instead of generated shapes. Test:
`packages/core/src/golden-traces.test.ts`.

**Property 23 - Golden verdicts do not depend on edge order (G-78).** For all permutations of a
golden trace's edge array (seeded `RUNS`, 200 per trace), core's non-`focus-lost` findings have
the same kinds, node sets, containers and replay lengths as for the recorded order (19.8).
Property 10 states the same for generated graphs. This case runs it on real recordings, whose
dialogs repeat across macro states.

## Error Handling

- School of thought: never invent data to avoid a throw. A missing `nodes[id]` in `classify` is a
  malformed trace — label it by ID, do not crash; a `null` adjacency entry is a bug in the caller and
  surfaces as a TypeError with the graph in the stack.
- `evaluate` with an invalid `urlMatches` pattern throws (the `RegExp` constructor's `SyntaxError`, which names the pattern): a typo in a task file must fail loudly at
  load, not silently never match. `RegExp` construction happens per call.
- `buildGraph` accepts edges whose endpoints are absent from `nodes` (the explorer may probe a state
  it then drops) and adds them to `Graph.nodes`; `classify` skips components it cannot reach, so a
  partial trace yields fewer findings, never a crash.
- No `console` output anywhere in the package, and no `process.exit`: exit codes belong to
  `packages/cli/src/bin.ts` (0 clean, 1 traps/blocked, 2 error).

## Testing Strategy

1. **Regression set first.** `packages/core/src/core.test.ts` asserts the seven pinned scenarios from
   `scenarios.ts`/`expected.ts` field by field (hash, graph nodes, adjacency, SCCs, findings,
   replays, evaluation): trap with container "Join the Coven" and replay `['Tab','Enter']`;
   escapable dialog → `intentional-loop`; truncated → no `trap`; observed `Escape` to a dead-end
   focus → `trap` (it was `intentional-loop` before #108); native dialog ring through `<body>` → `intentional-loop` with
   container "Familiar"; `completed` replay `['Tab','Enter','Tab']`; `stateHash` deterministic plus
   `all`/`textVisible`/`urlMatches`.
2. **Properties 1–5, 7–10** in `packages/core/src/pbt.test.ts` and the page-ring exit property in
   `packages/core/src/exits.test.ts`, each with `numRuns: 200` (`NUM_RUNS`), generators in
   `test-arbitraries.ts`. Property 2 compares against a brute-force reachability closure. fast-check
   prints its seed on failure by default. Regressions #4 and #15 are example tests in the same file.
3. **Fixture traces.** `core.test.ts` classifies `traces/sample/cursed.sample.trace.json` and expects
   the recorded findings (a `trap` and a `blocked`, empty goal set). Golden traces under
   `traces/golden/` are recorded by CI (`.github/workflows/golden.yml`): cursed checkout holds a
   `trap` and a `blocked`; the fixed checkout holds an `intentional-loop` and a `completed`; haunted
   settings holds an `intentional-loop` and a `completed`. `golden-traces.test.ts` (G-78) re-classifies
   the committed goldens with core on every run and checks AT1-AT3 on core's own verdicts
   (Properties 22 and 23).
4. **Determinism.** `packages/explorer/src/explore.test.ts` records the trap room five times and
   compares node, edge and finding sets (AT4); core-level edge-shuffle independence is Property 10.
5. **Explorer-side boundaries.** The `iframe`, `variant-loop`, `same-document` and `inline-goal` cases
   in `explore.test.ts` pin Requirements 7.3, 8.4 and 14.

Mutant review (task 9.2, Requirement 17.7, G-65). `node packages/core/src/mutation-review.mjs`
applies each mutant below to one core source file, runs the core suite, and restores the file. A
mutant counts as killed only when a test of the property it targets fails, not just any test. The
run on 2026-12-02 (Windows, 64 tests in the baseline) killed all 22. The first run had 63 tests and
M13 survived: Property 10's shuffle used random graphs, which almost never contain a recoverable
dialog ring with several leaving edges. Property 10 now has a second case over
`escapableRingArb` with two decoy exits, and M13 fails it.

| Mutant | Code | Targets | Failing tests | On target |
|---|---|---|---|---|
| M01 | `stateHash` drops `expanded` | P1, P16 | 4 | 3 |
| M02 | `stateHash` sorts `openDialogs` | P1 (list order) | 1 | 1 |
| M03 | `stateHash` stringifies the object (key order leaks) | P16 | 3 | 1 |
| M04 | `scc` tests `index` instead of `onStack` | P2, P11, scc units | 4 | 3 |
| M05 | `scc` leaves components unsorted | P2, scc units | 10 | 4 |
| M06 | `classify` lets `<body>` vote on `inDialog` | P3, P7 | 8 | 3 |
| M07 | `classify` takes SCCs over all keys | P3, P12, P14 | 13 | 5 |
| M08 | trap replay is `[]` | P4, P14 | 6 | 2 |
| M09 | no `truncated` guard | P5, P13 | 6 | 3 |
| M10 | page-level Tab boundaries ignored | P6 (`exits.test.ts`) | 23 | 2 |
| M11 | `completed` takes the first goal, not the nearest | P8 | 1 | 1 |
| M12 | BFS becomes DFS | P9, P15, P17 | 2 | 2 |
| M13 | loop exit judged on the first leaving edge only | P10 | 2-3 | 1-2 |
| M14 | any key from any role qualifies as an exit | P12 | 3 | 2 |
| M15 | no internal-cycle guard | P14 | 3 | 1 |
| M16 | BFS walks edges sorted by key name | P17 (tie example) | 1 | 1 |
| M17 | module-level replay cache keyed by endpoints | P17 | 7 | 2 |
| M18 | `any` reads its first child only | P18 | 2 | 1 |
| M19 | `all` behaves like `any` | P18, evaluate units | 3 | 3 |
| M20 | empty `any` is `true` | evaluate units | 2 | 1 |
| M21 | `focused` ignores role | evaluate units | 1 | 1 |
| M22 | invalid pattern returns `false` | evaluate units | 2 | 2 |
| M23 | trap/loop label drops the role | P19 | 2 | 1 |
| M24 | label has no node-ID fallback (11.3) | P19 | 2 | 2 |
| M25 | trap sentence starts lower-case | P19 | 3 | 2 |
| M26 | colour word ("grey") in the focus-lost text | P19 | 1 | 1 |
| M27 | intentional-loop names the exit by node ID | P19 | 2 | 1 |
| M28 | trap lists node IDs instead of labels | P19 | 2 | 1 |
| M29 | `completed` always says "key presses" (the dev text before G-68) | P19 | 3 | 2 |
| M30 | `blocked` always says "reachable focus positions" (the dev text before G-68) | P19 | 2 | 2 |
| M31 | schema: `FocusSnapshot.isBody` not required | R18.1, P21 | 2 | 2 |
| M32 | schema: `Edge` accepts unknown fields | R18.1, P21 | 2 | 2 |
| M33 | schema: `inDialog` not nullable | R18.3, P20 | 3 | 3 |
| M34 | schema: `Space` missing from `Key` | R18.4, P20 | 3 | 3 |
| M35 | schema: `Finding.container` not nullable | R18.3, P20 | 3 | 3 |
| M36 | schema: `stats.truncated` dropped from `properties` | R18.1, P20 | 4 | 4 |
| M37 | schema: empty `explanation` accepted | R18.7 | 1 | 1 |
| M38 | schema: duplicate `task.keys` accepted | R18.7 | 1 | 1 |
| M39 | `Escape` is not a qualifying exit | P22 | 13 | 2 |
| M40 | a two-control ring is never a trap | P22 | 19 | 3 |
| M41 | ring entry is the first ring node in edge-insertion order, not the first sorted one | P23 | 6 | 3 |

G-68 run (2026-12-03, Windows, 67 tests in the baseline): 30 of 30 killed, M01-M22 with the
counts above except M05 11 and M15 4 failing tests this run (M13 2). Property 19's per-kind coverage check sits in
`afterAll`, a hook rather than a test. The script counts failing tests only, so no kill above relies on it.

G-77 run (2026-12-03, Windows, 116 tests in the baseline): 38 of 38 killed. Failing-test counts for
M01-M30 match the table except M04 3, M05 11, M12 3, M15 4 and M24 4 (M24 also fails Properties
20 and 21, whose generator drops snapshots). M31-M38 mutate
`packages/core/schema/trace.v1.json`. The schema test found no drift between the schema and
`types.ts` at `1ff5019`; Requirement 18 is a guard, not a fix.

Contract mutants (Requirement 18.2). `types.ts` is frozen, so these were applied by hand to the
working tree, `pnpm --filter @tabquest/core typecheck` was run, and the file was restored from git
(never committed; `git status` clean for it afterwards). Each failed `tsc` with an error on a field
map in `schema-parity.test.ts`:

| Mutant | Change to `types.ts` | `tsc` errors in the parity test |
|---|---|---|
| T1 | `FocusSnapshot` gains `foo: string` | TS1360 (`satisfies Shape<FocusSnapshot>`) |
| T2 | `Trace.browser` becomes optional | TS2322 (`satisfies Shape<Trace>`) |
| T3 | `FocusSnapshot.inDialog` drops `null` | TS2322 (`satisfies Shape<FocusSnapshot>`) |
| T4 | `Key` gains `'ArrowDown'` | TS1360 (`satisfies Record<Key, true>`) |
| T5 | `Edge` loses `to` | TS2353 (`satisfies Shape<Edge>`) |
G-78 run (2026-12-03, Windows, 82 tests in the baseline, the 15 new ones in
`golden-traces.test.ts`): 33 of 33 killed. The three new mutants ran as M31-M33 and are now
M39-M41, because G-77 (#177) numbers its schema mutants M31-M38. A second run restricted to `golden-traces.test.ts`
shows which older mutants the goldens also catch, with their failing golden tests: M05 3, M07 3,
M08 1, M10 2, M12 11, M15 2, M23 3, M25 1, M27 2 and M28 1. The other older mutants pass
it. M09 is an example: the goldens are not truncated. One candidate was dropped because it survived
Property 22. With goals removed from the recovery positions (`new Set([...pageBoundaries])`), all
three goldens keep their verdicts, because every recovering ring in them also reaches a
page-level Tab boundary. The goldens cannot tell that mutant apart, and 4 tests in the
generated-graph properties fail on it.

The script is a manual check, not part of `pnpm test`, because it runs the suite once per mutant.
The older suites (`pbt.test.ts`, `kiro-properties.test.ts`) are unseeded, so a count can move by
one between runs. Two full runs compared line by line (before and after the SonarCloud fixes)
matched except M13, where the original Property 10 case also caught it in one run (2 or 3 failing
tests). The seeded decoy-exit case caught M13 in both runs.

## Drift found (Kiro audit, 2026-12-02)

Audited against `packages/core/src/**`, `packages/explorer/src/explore.ts`, their tests and the
`GOAL.md` trap Decision. No code was changed.

- **Stub replaced by real core.** The spec said `stub.ts` and `stub.test.ts` were current. Shipped:
  `core.ts` exports `kiroCore`, `index.ts` exports `core = kiroCore`, `stub.ts` is gone and the seven
  scenarios live in `scenarios.ts`/`expected.ts`, asserted by `core.test.ts`. Module table and
  Testing Strategy rewritten; Requirement 13.4 corrected.
- **Trap definition (first pass, superseded by the next bullet).** Requirement 4.1 then stated "no qualifying exit" (not "no edge of any key"),
  and the precise code conditions: ring shares no node with the top-level ring (the old text said
  "is not the top-level ring"), closure must miss `start`, top ring and goals, and the exit test
  looks only at edges leaving the ring.
- **Trap definition after #108 (second pass, 2026-12-02).** #108 (71cc5a9) merged the recovery
  reachability Decision into `GOAL.md` and `classify.ts`. Requirements 4 and 5 and design steps 3-6
  are rewritten to it. A ring is a `trap` when no all-key path reaches a reachable goal or an observed
  page-level Tab boundary. The top-level ring and the `start`, first-Tab and initial-position
  exemptions are gone (4.3). A qualifying exit no longer exempts a ring and only labels an
  `intentional-loop` when its route reaches recovery without re-entering the ring (5.1, 5.2).
  Properties 3, 6 and 7 are restated, and Property 6's dead-end clause is retired because #108
  removed that regression. The explorer's ambiguity rule (inconclusive when several
  Escape/Enter/Space routes reach one `<body>` vertex with untested Tab directions) is cross-referenced
  as 4.9. The independent property suite in #115 asserts the same definition (its Properties 12 and
  14).
- **Exits apply to every ring.** Design steps 4–6 and new Requirement 5.6 record that a page ring
  with a qualifying exit is neither a trap nor an `intentional-loop`; only a ring with one dialog
  name and an exit becomes `intentional-loop` (`exits.test.ts`). The old text implied dialog-only.
- **No-exit but reachable ring** (first pass 5.7, merged into 5.6 after #108): neither finding.
- **Truncation.** Requirement 6.2 says no `trap` and no `blocked` when truncated; the old 6.3
  "describe in plain language" is replaced by "emit no `blocked`" because core emits no such text.
  `truncated` is set by the explorer, including when a probe replay misses its source.
- **Trap replay and container.** Replay is the shortest path to the first sorted component node, an
  entry path (4.7); container is `null` for page rings or mixed dialog names (4.6); trap explanation
  contents added (4.9).
- **`completed`.** Old 7.3 said the explorer "appends the press". Shipped mechanism: the goal flag is
  part of a focus position's identity, so an inline goal is its own node and core's shortest path
  already contains the press. Explanation text and `container: null` added.
- **`blocked`.** Old text said it names the nearest node; shipped: `nodes: [start]`, empty replay,
  explanation with the reachable-position count (8.1). Tasks 5.5 corrected.
- **`focus-lost`.** Core emits one finding listing all reachable `<body>` nodes entered across a macro
  change. The explorer narrows it to same-document edges from a focused (non-`<body>`) control to
  `<body>` and rewrites the replay (new 8.4). This is the "needs a focused control" rule; it lives in
  the explorer, not core.
- **Iframe boundary** (new Requirement 14). Core has no iframe logic. The explorer drops a trap whose
  nodes are all `iframe`. After #109 the explorer also stops a walk when `Tab`/`Shift+Tab` stays on
  an iframe or shadow host, marks the run truncated and adds an inconclusive `focus-lost` disclosure
  (14.3); the iframe test asserts no trap and that disclosure. Requirement 12.2
  cross-references it.
- **SCC order.** Components come out in reverse topological order from sorted roots (3.4); the
  design's "partition invariant under shuffle" property for `scc` is not tested.
- **Properties.** Property 4 no longer claims the replay is checked as shortest; Property 8 no
  longer says `evaluate` selects the goal (`classify` takes `goalNodes`); Property 10 no longer
  claims a colour-free explanation check; test file names corrected from `*.pbt.test.ts` to
  `pbt.test.ts` and `exits.test.ts`.
- **fast-check seed reporting.** The spec required a custom configuration with `verbose`; shipped code
  uses fast-check's default failure output (13.2).
- **Requirement 15** added for the single API object, determinism and sample-trace classification.

## Open questions

1. Answered (G-77, #176): `packages/core/src/schema-parity.test.ts` checks the schema against the
   contract (Requirement 18, Properties 20-21). `pnpm check:schema` still validates the committed
   traces and task files.
2. Answered (G-65): `packages/core/src/building-blocks.test.ts` tests the `evaluate` edge cases
   (empty `all` true, empty `any` false, `focused` exact match, invalid `urlMatches` throws, also
   nested), and Property 18 tests the `all`/`any` laws.
3. Answered (G-68): Property 19 in `packages/core/src/explanation.test.ts` asserts Requirement
   11.1-11.3 and 11.5. It found two number-agreement defects: a one-press goal read "1 key
   presses", and a `blocked` start with no edges read "1 reachable focus positions".
4. Answered (G-65): the mutant review is recorded in Testing Strategy above (22 of 22 killed).
5. Answered (G-78): `packages/explorer/test/acceptance/check-traces.mjs` asserts AT1-AT3 on the
   recorded fields of fresh recordings in `golden.yml`, after merge, without running core.
   `packages/core/src/golden-traces.test.ts` now re-classifies the committed goldens with core on
   every pull request (Requirement 19, Properties 22 and 23).
6. Answered (G-65): Property 17 tests repeated-call determinism and edge-order effects, and an
   example pins the input-order tie-break.
7. A recoverable ring with a qualifying exit but no dialog name yields no finding at all (5.6). Is that intended for
   the nonvisual trace, or should such rings surface as `intentional-loop` with `container: null`?
8. Found by G-65: `all` and `any` short-circuit, so core never compiles an invalid `urlMatches`
   pattern that comes after a child that already decides the result (`all [false, invalid]`,
   `any [true, invalid]`). Requirement 9.2 holds only when evaluation reaches the pattern. Every
   shipped path validates all patterns at load through the CLI's `validatePredicate`, so no shipped
   behaviour is wrong. Should core also validate the whole tree before evaluating, for direct API
   users? Left unchanged here: it is a behaviour change, and the CLI already covers it.
