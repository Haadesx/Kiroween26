# Implementation Plan

`(G-11)` is the recorder half (`wp2-recorder`, branch `wp/wp2-recorder`), `(G-20)` the explorer half
(`hades-codex`, branch `codex/explorer`). Both exist on branches but are **not** merged into `dev`,
so their tasks stay open. Marked `[x]` = merged and verified on `dev` today.

- [x] 1. Contracts and ground truth (G-04)
  - [x] 1.1 Read `packages/core/src/types.ts`, `packages/core/schema/trace.v1.json` and `traces/sample/cursed.sample.trace.json`; confirm the trace shape the explorer must emit _(G-04)_
    _Requirements: 7.4, 7.6_
  - [x] 1.2 Confirm the fixture URLs and task files (`tasks/cursed-checkout.task.json`, `cursed-checkout-fixed`, `haunted-settings`) and that `startUrl` is a path resolved under the CLI `--base` _(G-04)_
    _Requirements: 8.3_
  - [x] 1.3 Confirm the Playwright key names for the five `Key` values, including Space as `' '` _(G-04)_
    _Requirements: 1.1_

- [ ] 2. Recorder — page runtime (G-11)
  - [ ] 2.1 Ship `pageRuntime(cmd)` as a single in-page function with `install | snapshot | signature | text | log` commands, so selectors and snapshots cannot drift apart _(G-11)_
    _Requirements: 2.1, 2.6_
  - [ ] 2.2 Selector ladder: `#id` → `[data-testid]` → unique `role + name` → structural path; verify the selector resolves to the same element _(G-11)_
    _Requirements: 2.2, 2.6_
  - [ ] 2.3 Accessible name and role resolution from ARIA attributes, computed role, then own text; `inDialog` from the closest open `dialog` / `[aria-modal=true]` _(G-11)_
    _Requirements: 2.4, 2.6_
  - [ ] 2.4 `visibleFocus` = `:focus-visible` **and** a painted outline or box-shadow; body snapshot with `isBody: true`, `role: null`, `inDialog: null` _(G-11)_
    _Requirements: 2.3, 2.5_
  - [ ] 2.5 `domSignature`: URL, open dialog names in document order, `[aria-expanded=true]` names, FNV-1a hash of the ordered tabbable selectors _(G-11)_
    _Requirements: 3.1, 3.4, 3.5_
  - [ ] 2.6 `focusin` log behind an init script that is also re-installed via `evaluate`, so `page.setContent()` keeps a live listener _(G-11)_
    _Requirements: 1.5, 10.1_

- [ ] 3. Recorder — Node wrapper (G-11)
  - [ ] 3.1 `KEY_PRESS: Record<Key, string>` plus `pressKey(page, key)` → press, stabilise, snapshot _(G-11)_
    _Requirements: 1.1, 1.4_
  - [ ] 3.2 `stabilize` = 2 × `requestAnimationFrame` in `page.evaluate`, with the document-swap retry family (≤ 4 attempts) _(G-11)_
    _Requirements: 5.1, 5.3, 5.4_
  - [ ] 3.3 A press that navigates must not be repeated: swallow the swap, release `Shift` defensively, settle the new document _(G-11)_
    _Requirements: 1.3, 5.4_
  - [ ] 3.4 `snapshotFocus`, `domSignature`, `visibleText`, `focusLog` wrappers that reject on an unexpected `PageResult` kind _(G-11)_
    _Requirements: 2.1, 3.1, 6.1_
  - [ ] 3.5 Browser tests: 10 `Tab` → 10 stable snapshots; same content twice → identical signatures; modal opens → signature changes and `Escape` restores focus; no skips _(G-11)_
    _Requirements: 10.2, 10.3, 10.5_

- [ ] 4. Explorer — fresh contexts and bounds (G-20)
  - [ ] 4.1 `withFreshPage(browser, url, deadline, run)` with the fixed context options, recorder installed before `goto`, and a deadline timer that closes the context _(G-20)_
    _Requirements: 4.3, 4.7, 4.8, 5.3_
  - [ ] 4.2 `ExplorationTimeout extends Error` carrying the cause; timeout returns the partial trace with `truncated: true` _(G-20)_
    _Requirements: 4.7, 9.2_
  - [ ] 4.3 Bound accounting: `maxMacroStates`, `maxTabRing`, `maxDepth` (macro hops only), `timeoutMs` (whole run), `stats.truncated` set exactly when one stops the run _(G-20)_
    _Requirements: 4.6, 7.5_

- [ ] 5. Explorer — level 1, the Tab ring (G-20)
  - [ ] 5.1 Walk `Tab` from a macro's entry focus until a node repeats or `maxTabRing`, recording one `Tab` edge per press and assigning `focusIndex` in walk order _(G-20)_
    _Requirements: 4.1, 4.5, 5.1_
  - [ ] 5.2 Walk `Shift+Tab`, compare with the reverse ring, and keep mismatches in the trace data rather than only a log _(G-20)_
    _Requirements: 4.2_
  - [ ] 5.3 Record self-edges when focus does not move, instead of assuming the press failed _(G-20)_
    _Requirements: 1.4_

- [ ] 6. Explorer — level 2, probes and BFS (G-20)
  - [ ] 6.1 Probe `Enter`/`Space`/`Escape` from every focus position listed in `task.keys`, one fresh context per probe _(G-20)_
    _Requirements: 4.3, 6.4_
  - [ ] 6.2 Replay the known shortest prefix, assert it landed on the source node, then press; a miss sets `truncated` and adds no edge _(G-20)_
    _Requirements: 4.3, 4.4_
  - [ ] 6.3 Enqueue unseen signatures breadth-first; guarantee the discovered set depends on the page and the bounds only _(G-20)_
    _Requirements: 4.5_
  - [ ] 6.4 Evaluate `task.goal` with `core.evaluate` at every reached node, collect goal nodes, then call `core.classify(graph, start, goalNodes, nodes, truncated)` and store its findings _(G-20)_
    _Requirements: 6.1, 6.2, 6.3_

- [ ] 7. Trace writing and validation (G-20)
  - [ ] 7.1 `writeTrace(trace, path)` → 2-space JSON plus trailing newline, parents created, no dependencies _(G-20)_
    _Requirements: 7.1_
  - [ ] 7.2 Emit `schema: 'tabquest.trace/v1'`, `engine: 'playwright'`, the real Chromium version, and 1-based `steps[].i` with key and node per press _(G-20)_
    _Requirements: 7.2, 7.3_
  - [ ] 7.3 Validate every emitted trace with `ajv` against `packages/core/schema/trace.v1.json` in tests, truncated or not; `pnpm check:schema` covers `traces/**` in CI _(G-20)_
    _Requirements: 7.4, 7.6, 10.4_
  - [ ] 7.4 Two runs deep-compare equal on `nodes`/`macros`/`edges`/`findings`; only `recordedAt` and timing numbers may differ (AT4) _(G-20)_
    _Requirements: 7.5, 7.6_

- [ ] 8. Fixtures and golden traces (G-20, G-23)
  - [ ] 8.1 Explore Cursed Checkout: one `trap`, container "Join the Coven", replay ≤ 15 keys, ≤ 90 s, not truncated (AT1) _(G-20)_
    _Requirements: 6.3, 7.5_
  - [ ] 8.2 Explore `?fixed=1` and Haunted Settings: `completed` with a keyboard-only replay; `intentional-loop` and zero traps respectively (AT2, AT3) _(G-20)_
    _Requirements: 6.3_
  - [ ] 8.3 Record golden traces five times in CI and commit them from the workflow, never by hand; bundle them into the web app (G-23) _(G-23)_
    _Requirements: 7.5, 8.1, 8.2_

- [ ] 9. Guardrails in the code (G-11, G-20)
  - [ ] 9.1 No synthetic `KeyboardEvent`, no `element.focus()` to reach a node, no `waitForTimeout` or sleep anywhere in the package or its tests _(G-11)_
    _Requirements: 1.2, 5.2_
  - [ ] 9.2 One page, one browser, Chromium only, no iframes; the hosted demo replays CI traces and never explores in-browser _(G-20)_
    _Requirements: 8.1, 8.2, 8.4_
  - [ ] 9.3 Errors propagate with the key or selector in the message; nothing is swallowed to keep a run green _(G-11)_
    _Requirements: 9.1, 9.3, 9.4_

- [x] 10. AT5 and bound tests in the acceptance suite (G-56, `mate-kiro`, branch `kiro/at5-bounds`)
  - [x] 10.1 `test/acceptance/at5-codegen-polarity.test.ts`: explore Cursed Checkout, `generateSpec`, write the spec plus a minimal Playwright config into a temp dir inside the package (so `@playwright/test` resolves), run `@playwright/test/cli` twice with `TABQUEST_TASK_URL`, read the JSON report _(G-56)_
    _Requirements: 11.1, 11.4; Property 11_
  - [x] 10.2 Assert red on `/cursed-checkout/` (≥ 1 failure, only `trap:` tests, none on the `toBeVisible` premise) and green on `?fixed=1` (0 failed, 0 skipped, ≥ 1 passed) _(G-56)_
    _Requirements: 11.2, 11.3; Property 11_
  - [x] 10.3 `test/acceptance/bounds.test.ts`: default bounds not truncated; `maxMacroStates: 2`, `maxDepth: 1`, `maxTabRing: 3` each truncated, no `trap`, schema-valid _(G-56)_
    _Requirements: 12.1, 12.5, 12.7; Property 12_
  - [x] 10.4 Count checks per bound: macro count, 0-1 BFS macro-hop depth from an independently hashed start macro, nodes and distinct selectors per macro _(G-56)_
    _Requirements: 12.2, 12.3, 12.4; Property 13_
  - [x] 10.5 `timeoutMs`: advance `performance.now` past the deadline at the third fresh context; assert a truncated, trap-free, step-free, schema-valid trace _(G-56)_
    _Requirements: 12.6; Property 14_
  - [x] 10.6 Run `pnpm --filter @tabquest/explorer test:acceptance`, `pnpm --filter @tabquest/explorer test` and `pnpm lint`; new tests add < 3 min _(G-56)_
    _Requirements: 10.5, 11.4_
  - [x] 10.7 Review fixes on c7a5300 (`hades-codex`): AT5 red only when each Escape test's result is `failed` with one error on the generated `toBeHidden` postcondition line (JSON report `location`), no other failure; `maxDepth` check rewritten as a 0-1 BFS over focus node ids from the initial node, min per macro over reachable nodes _(G-56)_
    _Requirements: 11.2, 12.3; Properties 11, 13_
