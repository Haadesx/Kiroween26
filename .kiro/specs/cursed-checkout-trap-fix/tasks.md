# Implementation Plan — Cursed Checkout keyboard trap fix

Status on `dev` (2026-12-02): the fix itself is implemented and covered by e2e tests as part of the fixtures
item G-10 (`5846727`, adjusted in `c5ef0e8`). What is still open is TabQuest's own verdict on the fixed page —
AT3 (explore → `completed`) and AT5 (codegen spec red on cursed, green on fixed) — which needs the explorer
(G-20) and the CLI (G-21) merged, and the golden traces (G-23) for the hook to replay.

`[x]` = present and verified on `dev` today, with the file that proves it. `[ ]` = open.

- [x] 1. Pin the defect before changing anything
  - [x] 1.1 Keep the cursed behaviour in `apps/fixtures/src/cursed-checkout/cursed.ts` (div close at `:24-32`, swallowed Escape at `:44-46`, Tab wrap at `:48-52`, valid-email notice at `:57-63`, div Place order at `:67-75`) _(Requirement 1.1, 2.1, 3.1, 4.1)_
  - [x] 1.2 Assert containment over 23 presses, the non-focusable close control and the unreachable Place order, so nobody can "fix" the trap by accident: `apps/fixtures/tests/cursed-trap.e2e.ts:23-43,45-46,95-98` _(Requirements 1, 2, 3, 4)_
  - [x] 1.3 Assert the trap reproduces identically in two fresh contexts: `cursed-trap.e2e.ts:110-132` _(Requirement 14.1)_

- [x] 2. Share one page between the two profiles
  - [x] 2.1 Give both mount functions empty slots in the single HTML page: `apps/fixtures/cursed-checkout/index.html:107` (`place-order`), `:127` (`promo-close`), read by `page.ts:33-34` _(Requirements 13.1, 13.2)_
  - [x] 2.2 Select the profile from `?fixed=1` in `apps/fixtures/src/cursed-checkout/main.ts:9,14-18`; wire the already-correct cart once, before the branch (`main.ts:12`, `page.ts:72-92`) _(Requirement 11.1)_
  - [x] 2.3 Keep the shared modal lifecycle in `page.ts`: `openPromo` `:38-41`, `closePromo` `:44-47`, `showEmailError` `:54-60` _(Requirements 5.1, 10.2)_

- [x] 3. Fix the four defects in `apps/fixtures/src/cursed-checkout/fixed.ts`
  - [x] 3.1 Close control is a real `<button type="button" aria-label="Close">` with the same id/testid as the cursed div: `fixed.ts:27-37` _(Requirement 6.1)_
  - [x] 3.2 Escape closes the promo from anywhere inside it: `fixed.ts:47-53` _(Requirement 5.1)_
  - [x] 3.3 Closing, by any route, returns focus to the `#checkout` opener: `closeAndRestoreFocus` at `fixed.ts:21-24`, used by the button (`:34-36`), Escape (`:51`) and a valid submit (`:64`) _(Requirements 5.2, 5.3, 6.2)_
  - [x] 3.4 Keep Tab/Shift+Tab contained while the modal is open — containment was never the bug: `fixed.ts:54-58` _(Requirement 7.1)_
  - [x] 3.5 A valid email closes the promo instead of showing the coven notice: `fixed.ts:61-68`, invalid still hits `showEmailError` (`:67`) _(Requirements 10.1, 10.2)_
  - [x] 3.6 "Place order" is a real `<button>` that navigates to `./confirmation/?fixed=1`: `fixed.ts:70-79` _(Requirement 8.1, 8.2)_

- [x] 4. Verify the fixed profile with tests
  - [x] 4.1 Keyboard-only completion: Tab → Checkout → Enter → dialog → Escape → focus back on Checkout → Tab → Place order → Space → "Order placed", no pointer input: `apps/fixtures/tests/cursed-fixed.e2e.ts:4-29` _(Requirements 5.2, 6.2, 8.3, 9.1)_
  - [x] 4.2 Close control is reachable by role and name: `cursed-fixed.e2e.ts:16` _(Requirement 6.3)_
  - [x] 4.3 Static-scan parity: both profiles, both confirmation pages and Haunted Settings stay at zero serious/critical axe violations: `apps/fixtures/tests/axe.e2e.ts:13-19` _(Requirement 12.1)_

- [x] 5. Wire the fixture hook (G-24)
  - [x] 5.1 `.kiro/hooks/fixture-replay.json` runs `pnpm -s tabquest replay traces/golden --fail-on-diff` on any save under `apps/fixtures/`, so the fixed trace cannot drift silently _(Requirement 9.2, AT3 evidence)_
  - [x] 5.2 `scripts/check-hooks.mjs` validates the hook files and resolves the command against the repo's pnpm scripts and the CLI's command registry

- [ ] 6. TabQuest's verdict on the fixed page
  - [ ] 6.1 AT3: `tabquest explore tasks/cursed-checkout-fixed.task.json --base http://localhost:4173` (manual preview port) → `completed`, zero `trap`/`blocked`, `stats.truncated === false` _(Requirement 9.2)_ — half-observed on `dev` `ebcf270`: completed in **7 keys**, zero `trap`/`blocked`, 17 macro states, 81 nodes, but `truncated: true` at the 90 s bound. Needs a bounds decision (raise `timeoutMs` for this task or narrow it) from the G-20/G-23 owners, then the citation must be the golden trace with its `recordedAt`.
  - [ ] 6.2 AT5: `tabquest codegen <trace>.trace.json --out <dir>`, run with `TABQUEST_TASK_URL=…/cursed-checkout/` fails and with `…?fixed=1` passes _(Requirement 9.1)_ — the CLI is on `dev` (G-21 merged in `96b5585`); wp5-cli observed 4 failed / 4 passed on the same generated file (one test per duplicate trap route, so four until 6.4 dedupes), so what is missing is the golden trace to cite, not the command
  - [ ] 6.3 Run the fixture hook once for real, after G-23 records `traces/golden/` (today the validator warns that the directory does not exist yet)
  - [ ] 6.4 **Blocker outside this spec** — on `dev` `823f04a` the cursed run reports 4 `trap` findings that are all the same ring in "Join the Coven", plus 1 `blocked`; AT1 wants exactly one `trap` for that container. The top-level-ring half of this was real and is fixed (`3414b16`, honour qualifying exits on non-dialog rings): the run dropped from 7 traps to 4 between `ebcf270` and `823f04a`. What is left is deduplication — one container classified once per run. Owner: `classify()` in `packages/core` / the engine (G-20, `hades-codex` / `explorer-at`). The demo's "it names it a trap" line depends on it.
  - [ ] 6.5 **Blocker outside this spec** — `tasks/cursed-checkout-fixed.task.json` still truncates at the 90 s bound on `dev` `823f04a` (17 macro states, 80 nodes, 1701 presses, `truncated: true`), which is Requirement 9.3 and AT3's "not truncated"; raise that task's `timeoutMs` or narrow the task. Owner: whoever owns `tasks/**` + G-23. Three independent runs agree on the truncation but not on node/press counts, which is why the AT4 golden trace must be untruncated.

- [ ] 7. Capture the demo evidence
  - [ ] 7.1 Record the red → green clip (same spec, two URLs) for the submission video — owned by Hades (G-43)
