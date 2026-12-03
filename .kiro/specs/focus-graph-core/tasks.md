# Implementation Plan

Work items are marked `(G-15)` unless stated otherwise. `[x]` means the work is merged into `dev`
and visible in the named file; `[ ]` means it is not done or has no evidence in the repo. Audited
2026-12-02 against the shipped code. The seven stub scenarios are pinned in
`packages/core/src/scenarios.ts` and `packages/core/src/expected.ts` and asserted by
`packages/core/src/core.test.ts`; every task below keeps them green.

- [x] 1. Confirm the frozen contract and the agreed semantics before writing any code (G-04)
  - [x] 1.1 Read `packages/core/src/types.ts` (frozen, sha in `.orchestra/contracts.sha`) and `packages/core/schema/trace.v1.json`; note that `CoreApi` is the only integration point _(G-04)_
    _Requirements: 1.1, 2.1, 12.1_
  - [x] 1.2 Capture the seven accepted scenarios (trap, escapable loop, truncated, observed Escape to a dead-end macro, native dialog through `<body>`, `completed` replay, hash + predicates) as the regression set; shipped as `packages/core/src/scenarios.ts` and `packages/core/src/expected.ts` after `stub.test.ts` was retired _(G-04, G-16)_
    _Requirements: 5.3, 13.4_
  - [x] 1.3 Read issues #4 and #15 for the reasoning behind truncation, observed exits and `<body>` in a native dialog ring _(G-04)_
    _Requirements: 4.2, 5.3, 5.4_

- [x] 2. `stateHash` — deterministic macro IDs (G-15)
  - [x] 2.1 Implement `packages/core/src/stateHash.ts` over `[url, openDialogs, expanded, focusableHash]`, FNV-1a 32-bit, 8 lower-case hex characters, matching the stub's wire format _(G-15)_
    _Requirements: 1.2, 1.5, 1.6_
  - [x] 2.2 Lock the canonical vectors so golden traces stay interpretable (`48ec060c`, `57ffcde0`, `d7486e7f`, `63fd9dd7`); test "keeps the canonical vectors for golden traces" in `packages/core/src/pbt.test.ts` _(G-15)_
    _Requirements: 1.6_
  - [x] 2.3 Property tests: equal signatures hash equally, any field or list-order change hashes differently (Property 1, 200 runs) in `packages/core/src/pbt.test.ts` _(G-15)_
    _Requirements: 1.1, 1.3, 1.4, 13.1_

- [x] 3. `buildGraph` and the shared BFS (G-15)
  - [x] 3.1 Implement `packages/core/src/graph.ts`: adjacency map in input order, all edge endpoints in `Graph.nodes`, input not mutated, duplicates kept _(G-15)_
    _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_
  - [x] 3.2 Implement `packages/core/src/replayPlan.ts` (`bfsFrom` with parent map, `shortestReplay`), returning `[]` for `from === to` and `null` when unreachable _(G-15)_
    _Requirements: 10.1, 10.3, 10.4_
  - [x] 3.3 Property test: the replay is a real path of BFS-distance length, `[]` for `from === to`, `null` when unreachable (Property 9, 200 runs) in `packages/core/src/pbt.test.ts` _(G-15)_
    _Requirements: 10.1, 13.1_
  - [x] 3.4 Test that repeated calls give the same `shortestReplay` keys and that a reordered edge array keeps the length and the keys when the shortest path is unique (Requirement 10.2). The old wording ("shuffled edge order gives the same keys") contradicted 10.2, which breaks ties by input order; the diamond example in `building-blocks.test.ts` shows a reorder flipping a tie (Property 17, 200 seeded runs) _(G-65)_
    _Requirements: 10.2, 17.1, 17.2_

- [x] 4. `scc` — rings over Tab/Shift+Tab (G-15)
  - [x] 4.1 Implement `packages/core/src/scc.ts` as iterative Tarjan with sorted roots and sorted components _(G-15)_
    _Requirements: 3.1, 3.4_
  - [x] 4.2 Dedicated unit tests: an 80-node Tab ring is one sorted component; two rings joined back only by `Escape` stay separate once the graph is restricted and merge when it is not; an acyclic node is its own component (`building-blocks.test.ts`) _(G-65)_
    _Requirements: 3.1, 3.2, 3.3, 17.3, 17.4_
  - [x] 4.3 Property test: `scc` equals brute-force mutual reachability and partitions the node set (Property 2, 200 runs) in `packages/core/src/pbt.test.ts` _(G-15)_
    _Requirements: 3.5, 13.1, 13.3_

- [x] 5. `classify` — trap, intentional-loop, truncation (G-15)
  - [x] 5.1 Reachability from `start`, Tab-only ring computation, and the top-level ring as the ring of the first `Tab` target from `start`, in `packages/core/src/classify.ts` (#108 removed the top-level ring; see 11.1) _(G-15)_
    _Requirements: 4.1, 4.3, 4.4, 4.7_
  - [x] 5.2 (Superseded by 11.1 after #108.) Trap verdict: internal Tab edge, no qualifying exit among leaving edges, ring ∌ start, no shared node with the top ring, closure misses start/top ring/goals, not truncated; `container` from the shared non-`<body>` `inDialog` _(G-15)_
    _Requirements: 4.1, 4.2, 4.5, 4.6, 4.9_
  - [x] 5.3 (Superseded by 11.2 after #108.) `intentional-loop`: single dialog name plus a qualifying exit (`Escape`, or `Enter`/`Space` on a `button`/`link`), including to a dead-end macro; explanation names key and source control _(G-15)_
    _Requirements: 5.1, 5.2, 5.3, 5.5, 5.6, 5.7_
  - [x] 5.4 `<body>` abstains from the `inDialog` vote (#15), keeping a native dialog ring intentional _(G-15)_
    _Requirements: 5.4_
  - [x] 5.5 `completed` (fewest keys, ties by node ID), `blocked` (only when not truncated; `nodes: [start]`, empty replay, count of reachable positions), `focus-lost` (sorted, one finding), in the fixed finding order _(G-15)_
    _Requirements: 7.1, 7.2, 8.1, 8.2, 8.3, 11.4_
  - [x] 5.6 Property tests in `packages/core/src/pbt.test.ts`: escapable loop is never a trap (3), trap replay lands in the ring (4), truncation is never a verdict (5), `<body>` does not vote (7), completion is shortest (8), findings are deterministic and edge-order independent (10); observed exit beats a trap (6) via the #4 regression and the generated page-ring property in `packages/core/src/exits.test.ts`; 200 runs each _(G-15)_
    _Requirements: 4.7, 6.2, 13.1, 13.3_

- [x] 6. `evaluate` — the five predicate forms (G-15)
  - [x] 6.1 Implement `packages/core/src/predicate.ts`: substring for `textVisible`, `RegExp` for `urlMatches` (invalid pattern throws), exact role+name for `focused`, `all`/`any` via `every`/`some`, no mutation _(G-15)_
    _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_
  - [x] 6.2 Dedicated unit tests for the empty `all`/`any` edges, `focused` (role and name both exact), and an invalid `urlMatches` pattern, also nested; plus the `all`/`any` laws (Property 18, 200 seeded runs) in `building-blocks.test.ts`. Short-circuiting means core does not compile a pattern after a deciding child; recorded as design open question 8 _(G-65)_
    _Requirements: 9.2, 9.3, 9.4, 9.5, 17.5, 17.6_

- [x] 7. Assemble the API and switch the entry point (G-15, G-16)
  - [x] 7.1 `packages/core/src/core.ts` exports `kiroCore: CoreApi` as a plain object; no class, no module state, no `console` _(G-15)_
    _Requirements: 15.1, 15.4_
  - [x] 7.2 G-16 repointed `packages/core/src/index.ts` at `kiroCore`, deleted `stub.ts`, and kept the seven scenarios as pinned fixtures _(G-16)_
    _Requirements: 13.4_
  - [x] 7.3 `pnpm --filter @tabquest/core test` runs the property suite in the default run (GOAL.md G-15: 29 core tests, 200 runs per property) _(G-15)_
    _Requirements: 13.1_

- [x] 8. Real traces and determinism (G-15, G-23)
  - [x] 8.1 `packages/core/src/core.test.ts` classifies `traces/sample/cursed.sample.trace.json` and expects the recorded findings (a `trap` and a `blocked`, empty goal set) _(G-15)_
    _Requirements: 4.6, 15.3_
  - [x] 8.2 CI-recorded golden traces exist in `traces/golden/` (cursed: `trap` + `blocked`; fixed: `intentional-loop` + `completed`; haunted-settings: `intentional-loop` + `completed`), produced by `.github/workflows/golden.yml`; no core-side test classifies them _(G-23)_
    _Requirements: 5.1, 7.1, 8.1_
  - [x] 8.3 Determinism: `packages/core/src/pbt.test.ts` Property 10 (same input equal; shuffled edges equal on kind, container, sorted nodes, replay length) and the 5-run reproducibility case in `packages/explorer/src/explore.test.ts` (AT4) _(G-15, G-20)_
    _Requirements: 11.4, 15.2_

- [x] 9. Guard the scope in writing and in code (G-15)
  - [x] 9.1 No screen-reader, iframe, multi-browser or WCAG 2.4.11 logic in `packages/core/src`; the iframe boundary is handled in the explorer (task 10.2) _(G-15)_
    _Requirements: 12.1, 12.2, 12.3, 12.4_
  - [x] 9.2 Review pass: `node packages/core/src/mutation-review.mjs` runs 22 mutants (including the three named here: M09, M06, M07). Each one fails a test of the property it targets; table in design.md, Testing Strategy. The first run found M13 surviving Property 10, which led to the decoy-exit case _(G-65)_
    _Requirements: 13.3, 17.7_

- [x] 10. Shipped work not in the original plan
  - [x] 10.1 Qualifying exits apply to every ring, not only dialog rings, in `packages/core/src/classify.ts`; covered by `packages/core/src/exits.test.ts` (fix for fragmented page rings reported as false traps)
    _Requirements: 4.2, 5.6_
  - [x] 10.2 Explorer drops a `trap` whose nodes are all `iframe` and keeps iframe focus observations, in `packages/explorer/src/explore.ts`; at an iframe or shadow-root boundary it stops the walk, marks the run truncated and adds an inconclusive `focus-lost` (`focusBoundary`, #109); covered by "stops at an iframe boundary without calling it a keyboard trap" and "reports shadow-blur as inconclusive at the shadow-root boundary" in `packages/explorer/src/explore.test.ts`
    _Requirements: 14.1, 14.2, 14.3, 14.4_
  - [x] 10.3 Explorer narrows core's `focus-lost` to same-document losses from a focused control and rewrites the replay (`sameDocumentFocusLoss`, `addEdge`); covered by the `variant-loop` and `same-document` cases in `packages/explorer/src/explore.test.ts`
    _Requirements: 8.4_
  - [x] 10.4 Explorer makes the goal flag part of a focus position's identity so an inline goal gets its own node and replay; covered by the `inline-goal` case in `packages/explorer/src/explore.test.ts`
    _Requirements: 7.3_

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3"] },
    { "id": 1, "tasks": ["2.1", "3.1", "6.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "3.2", "6.2"] },
    { "id": 3, "tasks": ["3.3", "3.4", "4.1"] },
    { "id": 4, "tasks": ["4.2", "4.3", "5.1"] },
    { "id": 5, "tasks": ["5.2", "5.3", "5.4", "5.5"] },
    { "id": 6, "tasks": ["5.6", "7.1", "10.1", "10.2", "10.3", "10.4"] },
    { "id": 7, "tasks": ["7.2", "7.3", "8.1", "8.2", "8.3", "9.1", "9.2"] }
  ]
}
```

- [x] 11. Recovery-reachability trap definition (G-20, #108, shipped by `hades-codex`; spec text synced by Kiro in G-52)
  - [x] 11.1 `classify.ts`: page-level Tab boundaries plus reachable goals are the recovery positions; `canRecover` is their reverse all-key closure; trap ⇔ not truncated ∧ the ring cannot recover. No `start`, first-Tab or initial-position exemption _(G-20)_
    _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_
  - [x] 11.2 `intentional-loop` only for a single-dialog ring whose qualifying exit reaches recovery without re-entering the ring (`recoversOutside`); a blur that can recover only by re-entering the ring is never the named exit, while an `Escape` to `<body>` whose later `Tab` recovers outside the ring is (Chromium `blur-modal` case) _(G-20)_
    _Requirements: 5.1, 5.2, 5.3, 5.5, 5.6_
  - [x] 11.3 `blocked` explanation states the tested-key scope, the reachable count and any arrow-key roles reached _(G-20)_
    _Requirements: 8.1_
  - [x] 11.4 `packages/core/src/trap-soundness.test.ts` pins the adversarial examples; `expected.ts` now records the dead-end Escape scenario as a `trap` _(G-20)_
    _Requirements: 4.3, 4.4, 5.2, 5.3, 13.4_
  - [x] 11.5 Explorer re-classifies as truncated and reports an inconclusive `focus-lost` when several Escape/Enter/Space routes reach one `<body>` vertex with untested Tab directions (`unresolvedBodyReachableFromTrap`) _(G-20)_
    _Requirements: 4.9; keyboard-explorer 11.6_

- [x] 12. Kiro-authored property suite (AT8) (G-49)
  - [x] 12.1 Extend this spec: Requirement 16 and Properties 11-16, numbered after the existing ten _(G-49)_
    _Requirements: 16.1-16.8_
  - [x] 12.2 `packages/core/src/kiro-properties.test.ts`: SCC partition over the Tab/Shift+Tab subgraph vs independent mutual reachability (Property 11, 200 runs) _(G-49)_
    _Requirements: 16.1, 16.2_
  - [x] 12.3 Escapable ring with Escape or Enter/Space-on-button/link exit is never a trap (Property 12), truncation never yields a trap (Property 13), 200 runs each _(G-49)_
    _Requirements: 16.1, 16.3, 16.4_
  - [x] 12.4 Every reported trap is witnessed by an independent walker, non-vacuously (Property 14, 200 runs) _(G-49)_
    _Requirements: 16.1, 16.5_
  - [x] 12.5 `shortestReplay` minimal vs independent BFS, `null` iff unreachable (Property 15); `stateHash` key-order invariance and field sensitivity (Property 16), 200 runs each _(G-49)_
    _Requirements: 16.1, 16.6, 16.7_
  - [x] 12.6 `pnpm --filter @tabquest/core test` green; any counterexample recorded as a bugfix requirement first (none found if this line stays unchanged) _(G-49)_
    _Requirements: 16.8_
  - [x] 12.7 Rework Properties 12 and 14 for the GOAL.md trap Decision merged in #108 (recovery reachability). Against the merged classifier the old P12 (a qualifying exit always saves a ring) and P14 (no exit, no path to start or the top-level ring) failed 2 of 10 tests. That was a rule change, not a bug, so no bugfix requirement. New P12 asserts trap iff no recovery and intentional-loop iff recovery plus a qualifying exit; new P14 asserts soundness and completeness against an independent recovery oracle. Mutation check: six classifier mutants (no page boundaries, old qualifying-exit exemption, start-ring exemption, in-dialog Tab-to-body as a boundary, no truncation guard, any key labels the loop) each fail at least one of P12, P13 or P14 _(G-49)_
    _Requirements: 16.1, 16.3, 16.4, 16.5_
  - [x] 12.8 Codex review of #115 (fde226d): two more classifier mutants survived (no internal-cycle guard; no `recoversOutside` check). P14 now compares reported and expected trap rings in both directions, and P12 gains a re-entry case (qualifying exit that blurs back into the ring, separate non-qualifying route to recovery: no trap, no intentional-loop). Both mutants now fail _(G-49)_
    _Requirements: 16.3, 16.5_
- [x] 13. Direct evidence for the building blocks (G-65, #123, #154)
  - [x] 13.1 Requirement 17 and Properties 17-18; Property 9's "not tested" note and design open questions 2, 4 and 6 answered; open question 8 (short-circuit) added _(G-65)_
    _Requirements: 17.1-17.7_
  - [x] 13.2 Seeded `RUNS` in `test-arbitraries.ts` (`FC_SEED`, default 20261204, as in the web suite); the new properties use it _(G-65)_
    _Requirements: 13.1_
  - [x] 13.3 Property 10 second case: shuffled edges of an escapable dialog ring with two decoy exits keep the `intentional-loop` (kills M13) _(G-65)_
    _Requirements: 15, 17.7_
  - [x] 13.4 `pnpm --filter @tabquest/core test` green (64 tests), typecheck and lint clean, mutant review 22 of 22 _(G-65)_
    _Requirements: 17.7_
- [x] 14. Explanations are tested sentences (G-68, #161, #123 open question 3)
  - [x] 14.1 Requirement 11.5 (singular count) and 11.6 (word list, bare node ID); Requirement 7.1 wording; Property 19; open question 3 answered _(G-68)_
    _Requirements: 7.1, 11.1-11.6_
  - [x] 14.2 `packages/core/src/explanation.test.ts`: Property 19 with seeded `RUNS` (200), mixed generator, missing snapshots, per-kind coverage assertion; confirm it fails on dev ("1 key presses") _(G-68)_
    _Requirements: 11.1, 11.2, 11.3, 11.5_
  - [x] 14.3 `classify.ts`: "1 key press" and "1 reachable focus position" for counts of one; `expected.ts` updated for the one scenario that has one press _(G-68)_
    _Requirements: 7.1, 11.5_
  - [x] 14.4 Mutants M23-M30 in `mutation-review.mjs` (label drops role, label without the node-ID fallback, lower-case trap sentence, a colour word in focus-lost, node ID instead of label in intentional-loop and in trap, plural-only completed and blocked); full review run; `pnpm --filter @tabquest/core test`, typecheck, lint _(G-68)_
    _Requirements: 11.1, 11.2, 11.3, 11.5, 17.7_
- [x] 15. The schema mirrors the frozen contract (G-77, #176, #123 open question 1)
  - [x] 15.1 Requirement 18, Properties 20-21, the schema-only constraints list; open question 1 answered _(G-77)_
    _Requirements: 18.1-18.8_
  - [x] 15.2 `packages/core/src/schema-parity.test.ts`: `Shape<T>` maps for every fixed-shape contract object and `Record<Union, true>` maps for the literal unions, compared with the schema's `properties`, `required`, `null` acceptance, `enum` and `const` _(G-77)_
    _Requirements: 18.1-18.4_
  - [x] 15.3 Property 20 (seeded `RUNS`, contract-shaped generator, findings from `classify`, per-kind coverage) and Property 21 (delete a field or add `__extra` at every fixed-shape object); one rejected example per schema-only constraint _(G-77)_
    _Requirements: 18.5-18.7_
  - [x] 15.4 `ajv` as an explicit devDependency of `@tabquest/core` (it was only a root devDependency) _(G-77)_
    _Requirements: 18.2_
  - [x] 15.5 Mutation check: schema mutants in `mutation-review.mjs`; contract mutants (a new field, an optional field, a dropped `null`) applied by hand to `types.ts`, `typecheck` seen failing, file restored and never committed; record results in design.md (38 of 38, T1-T5 fail `tsc`) _(G-77)_
    _Requirements: 18.2, 18.8_
- [x] 16. Core re-classifies the committed golden traces (G-78, #178, design open question 5)
  - [x] 16.1 Requirement 19 and Properties 22-23; Testing Strategy item 3 and open question 5 answered _(G-78)_
    _Requirements: 19.1-19.9_
  - [x] 16.2 `packages/core/src/golden-traces.test.ts`: start node from the recorded replays (19.2); recorded findings are core findings, same (kind, container) pairs (19.3, 19.4); AT1-AT3 on core's verdicts (19.5-19.7); edge-order property with seeded `RUNS` (19.8) _(G-78)_
    _Requirements: 19.1-19.8_
  - [x] 16.3 Mutants M39-M41 of `classify.ts` in `mutation-review.mjs` (Escape not a qualifying exit, two-control ring never a trap, ring entry by edge order); full review 33 of 33; `pnpm --filter @tabquest/core test`, typecheck, lint _(G-78)_
    _Requirements: 19.9_
