# Implementation Plan

Work items are marked `(G-15)` unless stated otherwise. `[x]` means the work is merged into `dev`
today and verified there; `[ ]` means it is still open. The seven scenarios in
`packages/core/src/stub.test.ts` are the accepted semantics — every task below keeps them green.

- [x] 1. Confirm the frozen contract and the agreed semantics before writing any code (G-04)
  - [x] 1.1 Read `packages/core/src/types.ts` (frozen, sha in `.orchestra/contracts.sha`) and `packages/core/schema/trace.v1.json`; note that `CoreApi` is the only integration point _(G-04)_
    _Requirements: 1.1, 2.1, 12.1_
  - [x] 1.2 Capture the seven accepted scenarios in `packages/core/src/stub.test.ts` (trap, escapable loop, truncated, observed Escape to a dead-end macro, native dialog through `<body>`, `completed` replay, hash + predicates) as the regression set _(G-04)_
    _Requirements: 5.3, 13.4_
  - [x] 1.3 Read issues #4 and #15 for the reasoning behind truncation, observed exits and `<body>` in a native dialog ring _(G-04)_
    _Requirements: 4.2, 5.3, 5.4_

- [ ] 2. `stateHash` — deterministic macro IDs (G-15)
  - [ ] 2.1 Implement `packages/core/src/stateHash.ts` over `[url, openDialogs, expanded, focusableHash]`, FNV-1a 32-bit, 8 lower-case hex characters, matching the stub's wire format _(G-15)_
    _Requirements: 1.2, 1.5, 1.6_
  - [ ] 2.2 Lock the canonical vectors in a unit test so golden traces stay interpretable after G-16: `{url:'/cursed-checkout/',openDialogs:[],expanded:[],focusableHash:''}` → `48ec060c`; `{url:'/cursed-checkout/',openDialogs:['Join the Coven'],expanded:[],focusableHash:'abc123'}` → `57ffcde0`; `{url:'/x',openDialogs:['a','b'],expanded:[],focusableHash:'h'}` → `d7486e7f`; the same with `openDialogs:['b','a']` → `63fd9dd7` _(G-15)_
    _Requirements: 1.6_
  - [ ] 2.3 Property test: equal signatures hash equally, any field or list-order change hashes differently (§Property 1, 200 runs) _(G-15)_
    _Requirements: 1.1, 1.3, 1.4, 13.1_

- [ ] 3. `buildGraph` and the shared BFS (G-15)
  - [ ] 3.1 Implement `packages/core/src/graph.ts`: adjacency map in input order, all edge endpoints in `Graph.nodes`, input not mutated, duplicates kept (the explorer already de-duplicates by `from`+`key`+`to`; core does not reshape the trace) _(G-15)_
    _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_
  - [ ] 3.2 Implement `packages/core/src/replayPlan.ts` BFS (`Map<NodeId, {prev, key}>`) and `shortestReplay`, returning `[]` for `from === to` and `null` when unreachable _(G-15)_
    _Requirements: 10.1, 10.3, 10.4_
  - [ ] 3.3 Property test: the replay is a real path of BFS-distance length, deterministic across calls and edge order (§Property 9, 200 runs) _(G-15)_
    _Requirements: 10.2, 13.1_

- [ ] 4. `scc` — rings over Tab/Shift+Tab (G-15)
  - [ ] 4.1 Implement `packages/core/src/scc.ts` as iterative Tarjan with sorted roots and sorted components, so an 80-node ring cannot overflow the stack and output is order-stable _(G-15)_
    _Requirements: 3.1, 3.4_
  - [ ] 4.2 Unit tests: a Tab ring is one component; nodes joined only by `Escape` stay separate once the graph is restricted; singleton components are returned _(G-15)_
    _Requirements: 3.2, 3.3_
  - [ ] 4.3 Property test: `scc` equals brute-force mutual reachability on generated graphs (§Property 2, 200 runs) _(G-15)_
    _Requirements: 3.5, 13.1, 13.3_

- [ ] 5. `classify` — trap, intentional-loop, truncation (G-15)
  - [ ] 5.1 Reachability from `start`, Tab-only ring computation, and the top-level ring as the target of the first `Tab` from `start` _(G-15)_
    _Requirements: 4.1, 4.3, 4.4, 4.7_
  - [ ] 5.2 Trap verdict: internal Tab edge, no qualifying exit (Escape, or Enter/Space on a button/link), ring ∌ start, ring ≠ top-level, closure misses start/top ring/goal, not truncated; `container` from the shared non-`<body>` `inDialog` _(G-15)_
    _Requirements: 4.1, 4.2, 4.5_
  - [ ] 5.3 `intentional-loop`: qualifying exit via `Escape` or `Enter`/`Space` on a `button`/`link`, including to a dead-end macro; explanation names key and source control _(G-15)_
    _Requirements: 5.1, 5.2, 5.3, 5.5_
  - [ ] 5.4 `<body>` abstains from the `inDialog` vote (#15), keeping a native dialog ring intentional _(G-15)_
    _Requirements: 5.4_
  - [ ] 5.5 `completed` (fewest keys, ties by node ID), `blocked` (not truncated, names nearest node and reason), `focus-lost` (sorted), in the fixed finding order _(G-15)_
    _Requirements: 7.1, 7.2, 8.1, 8.2, 8.3, 11.4_
  - [ ] 5.6 Property tests: escapable loop is never a trap (3), trap replay reproduces the ring (4), truncation is never a verdict (5), observed exit beats a trap (6), `<body>` does not vote (7), completion is shortest (8), findings are deterministic and well-formed (10), 200 runs each _(G-15)_
    _Requirements: 4.6, 6.2, 13.1, 13.3_

- [ ] 6. `evaluate` — the five predicate forms (G-15)
  - [ ] 6.1 Implement `packages/core/src/predicate.ts`: substring for `textVisible`, `RegExp` for `urlMatches` (invalid pattern throws with the pattern in the message), exact role+name for `focused`, `all`/`any` with empty-`all` true and empty-`any` false, no mutation _(G-15)_
    _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_
  - [ ] 6.2 Unit tests, including the stub's `all` + `textVisible` + `urlMatches` case and the empty combinator edges _(G-15)_
    _Requirements: 9.4, 13.4_

- [ ] 7. Assemble the API and switch the entry point (G-15, handed to G-16)
  - [ ] 7.1 `packages/core/src/core.ts` exports `core: CoreApi` as a plain object; no class, no module state, no `console` _(G-15)_
    _Requirements: 2.4, 6.4, 12.1_
  - [ ] 7.2 Hand `core` to `hades-claude-orch`; G-16 repoints `packages/core/src/index.ts`, deletes `stub.ts` and keeps `stub.test.ts` green against the new implementation _(G-16)_
    _Requirements: 13.4_
  - [ ] 7.3 `pnpm --filter @tabquest/core test` and `pnpm verify` green on the branch, with the property suite in the default run _(G-15)_
    _Requirements: 13.1_

- [ ] 8. Real traces and determinism (G-15, G-23)
  - [ ] 8.1 Classify `traces/sample/cursed.sample.trace.json`: one `trap`, container "Join the Coven" _(G-15)_
    _Requirements: 4.5, 4.6_
  - [ ] 8.2 Classify the CI golden traces once recorded (G-23): cursed → trap; `?fixed=1` → `completed`, zero traps/blocked; haunted-settings → `intentional-loop`, zero traps (AT1–AT3) _(G-23)_
    _Requirements: 5.1, 7.1, 8.1_
  - [ ] 8.3 Five identical classifications deep-compare equal, and a shuffled-edge classification gives the same verdicts up to finding order and replay choice — compare kind + container + sorted nodes + replay length, the canonical form the parity suite uses (AT4) _(G-15)_
    _Requirements: 11.4, 13.3_

- [ ] 9. Guard the scope in writing and in code (G-15)
  - [ ] 9.1 No screen-reader, iframe, multi-browser or WCAG 2.4.11 logic enters core; findings are described as a bounded keyboard audit in every `explanation` consumer _(G-15)_
    _Requirements: 12.1, 12.2, 12.3, 12.4_
  - [ ] 9.2 Review pass: every property is broken by at least one deliberate mutant (drop the `truncated` guard, drop the `<body>` filter, use all-key SCCs) before the PR _(G-15)_
    _Requirements: 13.2, 13.3_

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
