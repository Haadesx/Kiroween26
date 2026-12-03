# Implementation Plan — Cursed Checkout keyboard trap fix

Status on `dev` `98af410` (2026-12-02): the fix is implemented and covered by e2e tests (G-10, `5846727`),
and TabQuest's own verdict has landed — AT1, AT3 and AT5 pass on the real fixtures with the original task
bounds (issue #17 for the Linux evidence, re-confirmed first-hand below). What is still open is only the
Kiro-side run of the hook (6.3), which waits on the golden traces (G-23) and on someone actually seeing a
hook fire in the IDE.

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
  - [x] 5.1 `.kiro/hooks/fixture-replay.json` runs `pnpm -s tabquest replay traces/golden --diff-only` on any save under `apps/fixtures/`, so the fixed trace cannot drift silently _(Requirement 9.2, AT3 evidence)_
  - [x] 5.2 `scripts/check-hooks.mjs` validates the hook files and resolves the command against the repo's pnpm scripts and the CLI's command registry

- [x] 6. TabQuest's verdict on the fixed page
  - [x] 6.1 AT3: `tabquest explore tasks/cursed-checkout-fixed.task.json --base http://localhost:4173` → `completed`, zero `trap`/`blocked`, `stats.truncated === false` _(Requirement 9.2)_ — passed. Linux evidence in issue #17 (real built fixtures, original bounds, exchanges #53/#55/#58): 17 macros, 87 nodes, 2,146 presses, 49.37 s, **untruncated**, zero `trap`/`blocked`, seven-key replay reached visible "Order placed" (`actions/runs/46825509636`). Re-confirmed first-hand on `dev` `98af410` (macOS, `pnpm build` first): 17 macros, 95 nodes, 2,589 presses, 61.5 s, untruncated, zero `trap`/`blocked`, completion replay `Shift+Tab Enter Escape Tab Tab Tab Enter`.
  - [x] 6.2 AT5: `tabquest codegen <trace>.trace.json --out <dir>`, run with `TABQUEST_TASK_URL=…/cursed-checkout/` fails and with `…?fixed=1` passes _(Requirement 9.1)_ — observed red→green by wp5-cli on dev + fixtures: 4 failed on the cursed URL, 4 passed on `?fixed=1`, same generated file. Since trap dedup reports one witness per equivalent ring the file now carries a single "Join the Coven" test; the golden trace replaces the scratch one when G-23 publishes it.
  - [x] 6.3 Run the fixture hook once for real in Kiro — done 2026-12-03 in Kiro CLI 3.8.1 (V3), session `sess_f3c7c490-a78c-46a4-a363-7444646cb71c`: baseline exit 0, red exit 1 (DIFFERENT), green exit 0 after Kiro rewrote tasks 3.2–3.3 (ce05cc0). Hook log and recording: `docs/kiro-evidence/g32-hook-red-green.md`
  - [x] 6.4 Duplicate trap reports — resolved upstream, not by this spec. The page-level traps were a real defect (`3414b16`, qualifying exits on non-dialog rings), and the remaining duplication was fixed by trap dedup (`938cf0e` in #55, "report one witness for equivalent trap rings"): on `dev` `98af410` the cursed task reports exactly one `trap` in "Join the Coven" plus the `blocked`, matching AT1 and issue #17 (8 macros, 32 nodes, 620 presses, 16.75 s there; 36 nodes here because G-35 added `#gift-wrap` to the cart).
  - [x] 6.5 Fixed-task truncation — resolved, and it was my error, not the task's. The fixed task does **not** truncate at the original bounds: 49.37 s on Linux (#17) and 61.5 s here. My earlier 90 s truncation came from running `pnpm tabquest` against a stale `packages/*/dist` built before the explorer's probe-batching and dedup landed. Reproductions must `pnpm build` first; no `timeoutMs` change is needed or wanted.

- [ ] 7. Capture the demo evidence
  - [ ] 7.1 Record the red → green clip (same spec, two URLs) for the submission video — owned by Hades (G-43)
