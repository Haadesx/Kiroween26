# Implementation Plan

`(G-11)` is the recorder (`wp2-recorder`), `(G-20)` the explorer (`hades-codex`), `(G-21)` the CLI and
codegen (`wp5-cli`), `(G-23)` golden traces. All of them are merged into `dev`. Audited against the
shipped code on 2026-12-02 (G-52, issue #114): `[x]` means the implementing file exists today and the
named test, workflow or script covers it; an open box means nothing ships for it yet. Re-checked against
`dev` on 2026-12-03 (G-73): 11.3 was closed by #127, and 12.5 was already covered by the CLI tests
from #47 and #52, which the earlier audit missed. 4.4 stays open: #127 added the bound tests and G-73
added the direct discarded-observation check for `maxTabRing`, but `maxMacroStates` and `maxDepth`
still lack it.

- [x] 1. Contracts and ground truth (G-04)
  - [x] 1.1 Read `packages/core/src/types.ts`, `packages/core/schema/trace.v1.json` and `traces/sample/cursed.sample.trace.json`; confirm the trace shape the explorer must emit _(G-04)_
    _Requirements: 7.4, 7.7_
  - [x] 1.2 Confirm the fixture URLs and task files (`tasks/cursed-checkout.task.json`, `tasks/cursed-checkout-fixed.task.json`, `tasks/haunted-settings.task.json`) and that `startUrl` is a path resolved under the CLI `--base` _(G-04)_
    _Requirements: 8.3, 15.1_
  - [x] 1.3 Confirm the Playwright key names for the five `Key` values, including Space as `' '` _(G-04)_
    _Requirements: 1.1_

- [x] 2. Recorder — page runtime (G-11)
  - [x] 2.1 `pageRuntime(cmd)` as a single in-page function with `install | snapshot | signature | text | log` commands, in `packages/explorer/src/recorder/page-runtime.ts`; covered by `packages/explorer/src/recorder/recorder.test.ts` _(G-11)_
    _Requirements: 2.1, 3.1_
  - [x] 2.2 Selector ladder `#id` → `[data-testid]` → unique `role=…[name=…]` → `nth-of-type` path (`selectorFor`); covered by the `selector fallbacks` block of `recorder.test.ts` _(G-11)_
    _Requirements: 2.2_
  - [x] 2.3 Accessible name (`aria-labelledby`, `aria-label`, label, `alt`/`title`/`placeholder`, own text) and role map; `inDialog` from the closest `dialog[open]` or `[role=dialog][aria-modal=true]`; covered by the `inDialog` and `role` blocks of `recorder.test.ts` _(G-11)_
    _Requirements: 2.4, 2.6_
  - [x] 2.4 `visibleFocus` = `:focus-visible` and a painted outline or box-shadow; body snapshot with `isBody: true`, `role: null`, `inDialog: null`, `rect: null`; covered by the `visibleFocus` and `isBody` blocks of `recorder.test.ts` _(G-11)_
    _Requirements: 2.3, 2.5_
  - [x] 2.5 `domSignature`: pathname plus search, rendered open dialog names, `[aria-expanded=true]` names, FNV-1a hash of the tabbable selectors in tab order; covered by the `domSignature` block of `recorder.test.ts` _(G-11)_
    _Requirements: 3.1, 3.2, 3.4, 3.5_
  - [x] 2.6 `focusin` log behind an init script that is also re-installed via `evaluate`, so `page.setContent()` keeps a live listener; covered by the `focusLog` block of `recorder.test.ts` _(G-11)_
    _Requirements: 1.5, 10.1_

- [ ] 3. Recorder — Node wrapper (G-11)
  - [x] 3.1 `KEY_PRESS: Record<Key, string>` plus `pressKey(page, key)` → press, stabilise, snapshot, in `packages/explorer/src/recorder/index.ts` _(G-11)_
    _Requirements: 1.1, 1.4_
  - [x] 3.2 `stabilize` = 2 × `requestAnimationFrame` in `page.evaluate`, with the document-swap retry (at most 4 attempts, `MAX_DOCUMENT_SWAPS`) _(G-11)_
    _Requirements: 5.1, 5.3, 5.4_
  - [x] 3.3 A press that navigates is not repeated: the swap is swallowed, `Shift` released after `Shift+Tab`, the new document settled; covered by "recovers when the pressed key navigates…" in `recorder.test.ts` _(G-11)_
    _Requirements: 1.3, 5.3_
  - [x] 3.4 `snapshotFocus`, `domSignature`, `visibleText`, `focusLog` wrappers that throw on an unexpected `PageResult` kind _(G-11)_
    _Requirements: 2.1, 3.1, 9.1_
  - [x] 3.5 Browser tests: ten `Tab` → ten stable snapshots; same content twice → identical signatures and logs; modal opens → signature changes and `inDialog` is the modal name _(G-11)_
    _Requirements: 10.1, 10.2, 10.3_
  - [ ] 3.6 Add the missing recorder test step: after the modal opens, one `Escape` returns focus to the opener, in `packages/explorer/src/recorder/recorder.test.ts` _(G-11)_
    _Requirements: 10.3_

- [ ] 4. Explorer — fresh contexts and bounds (G-20)
  - [x] 4.1 `withFreshPage(browser, url, deadline, run)` with `CONTEXT_OPTIONS`, recorder installed before `goto`, and a deadline timer that closes the context, in `packages/explorer/src/reset.ts` _(G-20)_
    _Requirements: 4.7, 4.8_
  - [x] 4.2 `ExplorationTimeout extends Error` carrying the cause; timeout during exploration returns the partial trace with `truncated: true`; covered by "returns a partial trace and closes the context when a reset stalls" in `packages/explorer/src/explore.test.ts` _(G-20)_
    _Requirements: 4.7, 9.2_
  - [x] 4.3 Bound accounting in `locate`: `maxMacroStates`, `maxTabRing` (selectors per macro and ring presses), `maxDepth` (macro hops only), `timeoutMs` (whole run); a refused observation is discarded and sets `truncated` _(G-20)_
    _Requirements: 4.6_
  - [ ] 4.4 Add explorer tests that drive `maxMacroStates`, `maxDepth` and `maxTabRing` to their limit and assert `stats.truncated` plus the discarded observation. Shipped in `packages/explorer/test/acceptance/bounds.test.ts` rather than `src/explore.test.ts` (task 14.3, 14.4): each tightened bound is truncated and its count stays inside the bound _(G-56, 38637e6, #127)_. The discarded observation is asserted directly for `maxTabRing` only, by "maxTabRing: 3 - the refused ring observation leaves no node and its press leaves no transition" in the same file: it finds the refused Tab and Shift+Tab landings on a fresh page without reading the trace, then asserts that the trace has no node at either landing, no Tab edge out of the known source node of the refused Tab press and no Shift+Tab edge out of the initial node, while the two accepted Tab edges between known nodes are present _(G-73)_. **Still open:** the same direct check for `maxMacroStates` and `maxDepth`. Their cases in `bounds.test.ts` assert only `stats.truncated`, schema validity, no `trap` and the aggregate counts (the `expectTruncatedWithoutTrap` helper plus the count checks); none identifies a press whose landing macro the bound refuses and asserts that its node and its edge are absent
    _Requirements: 4.6, 11.2_

- [x] 5. Explorer — level 1, the Tab ring (G-20)
  - [x] 5.1 `walkRing`: fresh context, replay and verify the prefix, press `Tab` until a node repeats, the macro changes or `maxTabRing`, one edge per press, `focusIndex` in first-seen order, `truncated` on a miss or an unclosed ring _(G-20)_
    _Requirements: 4.1, 4.4_
  - [x] 5.2 `walkReverse`: `Shift+Tab` from the same entry in its own context, compared with the first Tab edge into each node; mismatches appended to the explanation of trap and loop findings (`attachReverseMismatches`); covered by "discloses a one-way Tab ring…" in `explore.test.ts` _(G-20)_
    _Requirements: 4.2_
  - [x] 5.3 Self-edges when focus does not move (the iframe `Tab` self-edge); covered by "stops at an iframe boundary without calling it a keyboard trap" in `explore.test.ts` _(G-20)_
    _Requirements: 1.4_

- [x] 6. Explorer — level 2, probes and BFS (G-20)
  - [x] 6.1 `probeMacro`: for every focus position probe each of `Enter`/`Space`/`Escape` present in `task.keys`, one fresh context per key, the three keys of one source run concurrently and applied in `task.keys` order _(G-20)_
    _Requirements: 4.3, 4.9_
  - [x] 6.2 `probeKey` replays the known prefix, asserts it landed on the source node, then presses; a miss sets `truncated` and adds no edge _(G-20)_
    _Requirements: 4.3, 4.4_
  - [x] 6.3 Enqueue unseen macro states first-in first-out; the discovered set depends on the page and the bounds only; covered by "is reproducible: 5 runs…" in `explore.test.ts` _(G-20)_
    _Requirements: 4.5_
  - [x] 6.4 Evaluate `task.goal` with `core.evaluate` in `observe` (initial state too), collect goal nodes keyed by `[selector, goal]`, call `core.classify(graph, start, goalNodes, nodes, truncated)`; covered by "records an inline goal…" in `explore.test.ts` _(G-20)_
    _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

- [ ] 7. Trace writing and validation (G-20)
  - [x] 7.1 `writeTrace(trace, path)` → 2-space JSON plus trailing newline, parents created, no dependencies, in `packages/explorer/src/writeTrace.ts`; covered by the `writeTrace` block of `explore.test.ts` _(G-20)_
    _Requirements: 7.1_
  - [x] 7.2 Emit `schema: 'tabquest.trace/v1'`, `engine: 'playwright'`, `browser` as `<name> <version>`, sorted `nodes`/`macros`/`edges`, and 1-based `steps[].i` with key, node and `t` from `recordSteps` _(G-20)_
    _Requirements: 7.2, 7.3, 7.4, 7.5_
  - [x] 7.3 Schema validation in CI: `pnpm check:schema` (`scripts/validate-traces.mjs`) and `packages/explorer/test/acceptance/check-traces.mjs` run on the recorded traces in `.github/workflows/golden.yml` _(G-23)_
    _Requirements: 7.7_
  - [ ] 7.4 Validate every trace produced by an explorer unit test against `packages/core/schema/trace.v1.json` with `ajv`, truncated or not. The acceptance traces are validated (`assertSchemaValid` in `test/acceptance/harness.ts`, #127); the traces built in `src/explore.test.ts` are not. `ajv` resolves from the root `package.json`; `fast-check` became an explorer dev dependency in G-63 _(G-20)_
    _Requirements: 7.7_
  - [x] 7.5 Determinism: five runs deep-compare equal on node ids, edges and findings for each fixture task, and each run is not truncated (AT4), in `packages/explorer/test/acceptance/at4-determinism.test.ts` _(G-20)_
    _Requirements: 7.6_

- [x] 8. Fixtures and golden traces (G-20, G-23)
  - [x] 8.1 Explore Cursed Checkout: one `trap`, container "Join the Coven", replay ≤ 15 keys, ≤ 90 s, not truncated (AT1), in `packages/explorer/test/acceptance/at1-cursed-trap.test.ts` _(G-20)_
    _Requirements: 12.1_
  - [x] 8.2 Explore Haunted Settings (`intentional-loop`, zero traps, completed replay reveals "Settings saved", AT2) and `?fixed=1` (completed keyboard-only, zero trap/blocked, AT3), in `at2-haunted-settings.test.ts` and `at3-fixed-completed.test.ts` _(G-20)_
    _Requirements: 12.2, 12.3, 12.4_
  - [x] 8.3 Record golden traces in CI (`.github/workflows/golden.yml`): AT1–AT4, record once with `scripts/explore-task.mjs`, `check-traces.mjs`, `stable-trace.mjs`, commit `traces/golden/*.trace.json` from the workflow, bundle into the web app (G-23) _(G-23)_
    _Requirements: 7.6, 8.2, 12.1_

- [ ] 9. Guardrails in the code (G-11, G-20)
  - [x] 9.1 No synthetic `KeyboardEvent`, no `element.focus()` to reach a node, no `waitForTimeout` in `packages/explorer/src` (grep clean; the only `setTimeout` there is the deadline timer in `reset.ts`) _(G-11)_
    _Requirements: 1.1, 5.2_
  - [x] 9.2 One page and one browser per run, Chromium only; the hosted demo replays CI traces and never explores in-browser _(G-20)_
    _Requirements: 8.2, 8.4_
  - [x] 9.3 Non-swap errors propagate unchanged and non-timeout probe rejections are rethrown; covered by "still propagates failures that are not document swaps" in `recorder.test.ts` _(G-11)_
    _Requirements: 9.1, 9.3, 9.4_
  - [ ] 9.4 Replace or justify the 100 ms `setTimeout` readiness poll in `packages/explorer/test/acceptance/run.mjs`; steering forbids sleeps in tests (see Open questions in `design.md`) _(G-20)_
    _Requirements: 5.2_

- [ ] 10. Findings adjusted after classification (G-20)
  - [x] 10.1 Fold one dialog ring seen in several macro states into one finding with the shortest replay (`dedupeDialogRings`); covered by "reports one trap with a complete replay when the same dialog opens over two page states" in `explore.test.ts` _(G-20)_
    _Requirements: 11.4_
  - [x] 10.2 Drop a `trap` whose nodes are all `iframe` positions and keep iframe focus observations (`rawFindings` filter in `explore.ts`); covered by "stops at an iframe boundary without calling it a keyboard trap" in `explore.test.ts` _(G-20)_
    _Requirements: 11.3_
  - [x] 10.3 Replace core's `focus-lost` with same-document moves from a focused control (`sameDocumentFocusLoss`, `addEdge`); covered by the variant-loop and same-document cases in `explore.test.ts` _(G-20)_
    _Requirements: 11.5_
  - [x] 10.4 Concurrent probes applied in `task.keys` order so completion order cannot change node ids (`probeMacro`) _(G-20)_
    _Requirements: 4.3_
  - [ ] 10.5 Add an explorer-level test that a truncated run yields no `trap` or `blocked` finding. Half done: every truncated run in `test/acceptance/bounds.test.ts` asserts no `trap` (#127). No explorer-level test asserts no `blocked`, although the full Cursed Checkout run has a `blocked` finding; core tests cover that half _(G-20)_
    _Requirements: 11.2_

- [x] 11. Codegen (G-21)
  - [x] 11.1 `generateSpec(trace)` and `specFileName(taskId)` in `packages/explorer/src/codegen/index.ts`: byte-stable, trap test (replay, `Escape`, dialog hidden, focus left), close-control test, goal test from the shortest `completed` replay, comment for container-less traps, skipped placeholder when nothing is testable, `TABQUEST_BASE_URL`/`TABQUEST_TASK_URL` _(G-21)_
    _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7_
  - [x] 11.2 Codegen tests in `packages/explorer/src/codegen/codegen.test.ts`: byte stability, trap test shape, container-less comment, no close-control test without a focusable close control _(G-21)_
    _Requirements: 13.1, 13.2, 13.3_
  - [x] 11.3 Add a test that asserts AT5 (generated spec red on the cursed page, green on `?fixed=1`): `packages/explorer/test/acceptance/at5-codegen-polarity.test.ts` (task 14.1, 14.2) _(G-56, 38637e6, #127)_
    _Requirements: 13.2_

- [x] 12. CLI (G-21)
  - [x] 12.1 `tabquest explore`, `replay`, `codegen` in `packages/cli/src/cli.ts` and `commands.ts`, with the injected `Engine` in `engine.ts` and `bin.ts` as the only printer _(G-21)_
    _Requirements: 14.1, 14.3, 14.4, 14.6_
  - [x] 12.2 Exit codes 0 / 1 (trap or blocked) / 2 (usage error or crash) in `traces.ts` (`exitCodeFor`, `UsageError`) and `cli.ts`; covered by `packages/cli/src/cli.test.ts` _(G-21)_
    _Requirements: 14.2, 14.7_
  - [x] 12.3 Base URL resolution (`--base`, alias `--base-url`, `TABQUEST_BASE_URL`, default) and repo-relative `startUrl` kept in the written trace; covered by `packages/cli/src/url.test.ts` _(G-21)_
    _Requirements: 8.3, 14.5_
  - [x] 12.4 Task and trace shape checks in `readTask` and `readTrace` _(G-21)_
    _Requirements: 15.3_
  - [x] 12.5 Add CLI tests for `replay` (diff output, `--fail-on-diff`, exit 1 on a fresh blocking finding) and `codegen` (counts, placeholder warning) through the injected `Engine` in `packages/cli/src/cli.test.ts`: the `replay` block ("catches a changed edge and exits 1 only with --fail-on-diff", "reports a changed node set and a changed finding", "exits 1 when the fresh run finds a trap, even with identical traces") from 78e4b2a (#47), and the `codegen` count and placeholder-warning cases from d3fc2ad (#52) _(G-21)_
    _Requirements: 14.3, 14.4_
  - [x] 12.6 `tabquest replay --diff-only`: exit 1 only when a trace differs, 3 when none differs and a fresh run is truncated, else 0; the fresh trap/blocked verdict is printed but ignored; wins over `--fail-on-diff`; no flag means unchanged. Flag in `COMMAND_OPTIONS` and help text, logic in `replayCommand`, six tests in `cli.test.ts`, and `.kiro/hooks/fixture-replay.json` points at it _(Requirement 14.3, G-32)_
    _Requirements: 14.3_

- [x] 13. Task files (G-04, G-31)
  - [x] 13.1 `tasks/cursed-checkout.task.json`, `tasks/cursed-checkout-fixed.task.json`, `tasks/haunted-settings.task.json` with `DEFAULT_BOUNDS` values, and `tasks/tabquest-ui.task.json` (no `Enter`, `timeoutMs` 300 000) for the dogfood run _(G-04)_
    _Requirements: 15.1, 15.2_

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3"] },
    { "id": 1, "tasks": ["2.1", "3.1", "4.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4", "2.5", "2.6", "3.2", "4.2"] },
    { "id": 3, "tasks": ["3.3", "3.4", "4.3", "5.1"] },
    { "id": 4, "tasks": ["3.5", "5.2", "5.3", "6.1", "6.2"] },
    { "id": 5, "tasks": ["3.6", "6.3", "6.4", "7.1", "7.2", "10.4"] },
    { "id": 6, "tasks": ["4.4", "7.3", "7.5", "9.1", "9.2", "9.3", "10.1", "10.2", "10.3", "11.1", "12.1", "13.1"] },
    { "id": 7, "tasks": ["7.4", "8.1", "8.2", "9.4", "10.5", "11.2", "12.2", "12.3", "12.4"] },
    { "id": 8, "tasks": ["8.3", "11.3", "12.5"] }
  ]
}
```

- [x] 14. AT5 and bound tests in the acceptance suite (G-56, `mate-kiro`, branch `kiro/at5-bounds`)
  - [x] 14.1 `test/acceptance/at5-codegen-polarity.test.ts`: explore Cursed Checkout, `generateSpec`, write the spec plus a minimal Playwright config into a temp dir inside the package (so `@playwright/test` resolves), run `@playwright/test/cli` twice with `TABQUEST_TASK_URL`, read the JSON report _(G-56)_
    _Requirements: 16.1, 16.4; Property 14_
  - [x] 14.2 Assert red on `/cursed-checkout/` (≥ 1 failure, only `trap:` tests, none on the `toBeVisible` premise) and green on `?fixed=1` (0 failed, 0 skipped, ≥ 1 passed) _(G-56)_
    _Requirements: 16.2, 16.3; Property 14_
  - [x] 14.3 `test/acceptance/bounds.test.ts`: default bounds not truncated; `maxMacroStates: 2`, `maxDepth: 1`, `maxTabRing: 3` each truncated, no `trap`, schema-valid _(G-56)_
    _Requirements: 17.1, 17.5, 17.7; Property 15_
  - [x] 14.4 Count checks per bound: macro count, 0-1 BFS macro-hop depth from an independently hashed start macro, nodes and distinct selectors per macro _(G-56)_
    _Requirements: 17.2, 17.3, 17.4; Property 16_
  - [x] 14.5 `timeoutMs`: advance `performance.now` past the deadline at the third fresh context; assert a truncated, trap-free, step-free, schema-valid trace _(G-56)_
    _Requirements: 17.6; Property 17_
  - [x] 14.6 Run `pnpm --filter @tabquest/explorer test:acceptance`, `pnpm --filter @tabquest/explorer test` and `pnpm lint`; new tests add < 3 min _(G-56)_
    _Requirements: 10.5, 16.4_
  - [x] 14.7 Review fixes on c7a5300 (`hades-codex`): AT5 red only when each Escape test's result is `failed` with one error on the generated `toBeHidden` postcondition line (JSON report `location`), no other failure; `maxDepth` check rewritten as a 0-1 BFS over focus node ids from the initial node, min per macro over reachable nodes _(G-56)_
    _Requirements: 16.2, 17.3; Properties 14, 16_

- [x] 15. Recovery-reachability support in the explorer (G-20, #108, shipped by `hades-codex`; spec text synced by Kiro in G-52)
  - [x] 15.1 `unresolvedBodyReachableFromTrap`: several Escape/Enter/Space routes onto one `<body>` vertex with an untested allowed Tab direction make the run inconclusive (re-classify as truncated, add an "Exploration is inconclusive" `focus-lost`) _(G-20)_
    _Requirements: 11.6_
  - [x] 15.2 Body-landing hint in the recorder (`__tqBodyOrigin`) and Tab tests from newly reached navigation entries in `walkNavigation`; fixtures under `test/fixtures/trap-soundness/`, cases in `explore.test.ts` _(G-20)_
    _Requirements: 11.7_
  - [x] 15.3 Iframe and shadow-root boundaries (`focusBoundary`, #109): stop the walk, set `truncated`, add an inconclusive `focus-lost`; the CLI exits 3 for a truncated run with no blocking finding (`exitCodeFor`). Covered by "stops at an iframe boundary without calling it a keyboard trap" and "reports shadow-blur as inconclusive at the shadow-root boundary" in `explore.test.ts`, and the exit-3 cases in `packages/cli/src/cli.test.ts` _(G-20)_
    _Requirements: 11.8, 14.2, 14.3, 14.7_

- [x] 16. Rects in document coordinates (G-63, #103, `mate-kiro`, branch `kiro/scroll-rects`)
  - [x] 16.1 Add `fast-check` as a dev dependency of `@tabquest/explorer`. Write `src/recorder/scroll-rects.test.ts`: Property 18 (200 seeded runs) and the Tab walk down a long page. Confirm that both fail on dev _(G-63)_
    _Requirements: 2.7; Property 18_
  - [x] 16.2 `snapshot()` in `page-runtime.ts`: add `window.scrollX` / `window.scrollY` to the rect origin _(G-63)_
    _Requirements: 2.7_
  - [x] 16.3 Mutation check. Then run `pnpm --filter @tabquest/explorer test`, `test:acceptance`, `typecheck`, `pnpm lint`, and the web tests. The goldens are re-recorded by `golden.yml` after the merge _(G-63)_
    _Requirements: 2.7, 10.5_
  - [x] 16.4 Review fix (Codex CHANGES on 1d95cc5): narrow Requirement 2.7 and Property 18 to scroll-stable elements; viewport-fixed and stuck sticky controls are a stated limit (backwards-wisp Requirement 9.5) _(G-63)_
    _Requirements: 2.7; Property 18_
