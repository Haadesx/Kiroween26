# Verification report — fresh clone of `dev`

Date: 2026-12-02 (America/New_York)
Verified commit (latest): `1eb576a` (`dev`, 2026-12-03) — see the first section below
Earlier verified: `891294ce47b0`
Earlier verified commits: `ad78a9c08fe7a3186cd996bf2a6e2ce640bf2da4`
Earlier snapshot kept below: `1ddd476e9a183f067ab2fde087744c4f6c8fd380`
Clone: `git clone https://github.com/Haadesx/Kiroween26 && git checkout dev` into a new directory
Machine: macOS (darwin arm64), no CI runner

| tool       | version                                   |
| ---------- | ----------------------------------------- |
| Node       | v26.13.0                                  |
| pnpm       | 10.27.0                                   |
| Playwright | 1.65.2                                    |
| Chromium   | 159.0.8154.6 (Playwright's bundled build) |

Setup, exactly as a judge would run it (ports chosen to avoid collisions on this machine):

```sh
git clone https://github.com/Haadesx/Kiroween26
cd Kiroween26 && git checkout dev
pnpm i --frozen-lockfile
pnpm exec playwright install chromium
pnpm build
E2E_FIXTURES_PORT=47913 E2E_WEB_PORT=47914 pnpm verify
```

The final section below is measured at `ad78a9c`; the older dated sections are kept for their own SHAs
(`6afca05`, `1ddd476`). The first CI-recorded golden traces (`traces/golden/*.trace.json`) are part of
the clone.

## Run at `1eb576a` — deployed site after the paper restyle and the Kiro red→green (2026-12-03, 00:59–01:11 ET)

Pages finished deploying `1eb576a` at 00:59:38 ET; it carries #150 (maze), #153 (paper restyle), #160 (Kiro a11y
fixes), #163 (Kiro red→green + `replay --diff-only`), #152 (scroll-invariant rects) and the docs. The acceptance run
below started at 01:00:27 and ended about 01:11:17. A docs-only deploy of `761f0ab` landed at 01:10:35, near the end;
the two source trees differ only in `docs/BLOG_DRAFT.md`, so the same fixture code was under test throughout.
Exact-head CI at `1eb576a` passed: core 64, web 253, explorer 93, cli 56, scripts 53, fixtures e2e 12, web e2e 45
([run 47045577761](https://github.com/Haadesx/Kiroween26/actions/runs/47045577761); smoke after deploy:
[run 47046646565](https://github.com/Haadesx/Kiroween26/actions/runs/47046646565)).

### AT7 · deployed smoke — PASS (20/20)

```sh
node scripts/smoke-deployed.mjs
```

All 20 checks passed, including: app 200 + heading, three tasks, Cursed/Fixed/Settings 200 with their headings,
axe serious/critical = 0 on all three fixtures, Export test enabled and downloading a 2153-byte Playwright spec, and
no console errors across the run.

### AT1–AT5 + bounds · deployed fixtures — PASS (12/12)

```sh
pnpm build
cd packages/explorer
TABQUEST_BASE_URL=https://haadesx.github.io/Kiroween26/fixtures/ \
  pnpm exec vitest run test/acceptance --no-file-parallelism --reporter=verbose
```

```
 ✓ AT1 one trap in "Join the Coven", replayable in ≤15 keys, inside 90 s and not truncated 23450ms
 ✓ AT2 intentional-loop, zero traps, completed replay reveals "Settings saved" 5946ms
 ✓ AT3 completes keyboard-only with zero trap/blocked findings 64052ms
 ✓ AT4 cursed-checkout: 5 runs give identical node, edge and finding sets 113058ms
 ✓ AT4 haunted-settings: 5 runs give identical node, edge and finding sets 28895ms
 ✓ AT4 cursed-checkout-fixed: 5 runs give identical node, edge and finding sets 335751ms
 ✓ AT5 fails against /cursed-checkout/ and passes against /cursed-checkout/?fixed=1 29893ms
 ✓ bounds: default not truncated, and each tightened bound truncates without asserting a trap (5 tests)
      Tests  12 passed (12)
```

AT6 (UI keyboard-only, axe both themes, reduced motion, live region) is covered by the 45 web e2e tests above.
AT8/AT9 remain passing in the same exact-head CI run at `1eb576a` (64 core tests, provenance 0 failures); their
commands are unchanged from the `891294c` section below.

## Run at `891294c` — deployed site + fresh clone (2026-12-02, 20:30–21:00 ET)

Started against deploy `46979027251` for `7856585` (success, 2026-12-02 21:56Z) and finished after dev
moved: deploy `47011242626` for `891294c` succeeded at 2026-12-03 01:28Z (20:28 ET) while the suite was
running. Every deployed check below was re-run **after** that second deploy, and the fresh clone is
`891294c`; the older `ad78a9c` section is kept as history.

Site check: `https://haadesx.github.io/Kiroween26/` and `/fixtures/cursed-checkout/` both return 200.

### AT1–AT5 + bounds · deployed fixtures — PASS (12/12)

```sh
pnpm build        # the acceptance suite imports @tabquest/core from dist, not src
cd packages/explorer
TABQUEST_BASE_URL=https://haadesx.github.io/Kiroween26/fixtures/ \
  pnpm exec vitest run test/acceptance --no-file-parallelism --reporter=verbose
```

```
 ✓ AT1 one trap in "Join the Coven", replayable in ≤15 keys, inside 90 s and not truncated 24263ms
 ✓ AT2 intentional-loop, zero traps, completed replay reveals "Settings saved" 6397ms
 ✓ AT3 completes keyboard-only with zero trap/blocked findings 67288ms
 ✓ AT4 cursed-checkout: 5 runs give identical node, edge and finding sets 118096ms
 ✓ AT4 haunted-settings: 5 runs give identical node, edge and finding sets 30459ms
 ✓ AT4 cursed-checkout-fixed: 5 runs give identical node, edge and finding sets 329496ms
 ✓ AT5 fails against /cursed-checkout/ and passes against /cursed-checkout/?fixed=1 30551ms
 ✓ bounds: default not truncated, and each tightened bound truncates without asserting a trap (5 tests)
 Test Files  6 passed (6)
      Tests  12 passed (12)
   Duration  656.33s
```

Verdicts as the traces record them (same deployed build, `tabquest explore` per task):

| task | exit | stats | findings |
|---|---|---|---|
| `/cursed-checkout/` | 1 | 8 macro · 36 nodes · 840 presses · 23.8 s · not truncated | **1 trap** container `"Join the Coven"`, replay `Shift+Tab, Enter` (2 keys) · **1 blocked** |
| `/cursed-checkout/?fixed=1` | 0 | 17 macro · 95 nodes · 2731 presses · 67.6 s · not truncated | **intentional-loop** `"Join the Coven"` · **completed**, replay `Shift+Tab, Enter, Escape, Tab, Tab, Tab, Enter` (**7 keys**) |
| `/haunted-settings/` | 0 | 2 macro · 13 nodes · 168 presses · 6.4 s · not truncated | **intentional-loop** `"Choose your familiar"` · **completed**, replay `Shift+Tab, Enter` |

Note for anyone re-running: the acceptance suite resolves `@tabquest/core` through the package's
`dist`. With a stale `dist` (no `pnpm build` after checking out) AT1 fails on the *explanation string*
of the blocked finding — "The goal was never reached in 36 reachable focus positions…" — while the
graph is correct. That is a build-order trap, not a product failure; the fresh-clone run below builds
from nothing and is authoritative.

### AT6 · UI keyboard-only, axe, reduced motion, live region — PASS

Covered by the **45 web e2e tests** in the fresh-clone run below (keyboard-only operation of every control,
axe serious/critical = 0 in both themes, `prefers-reduced-motion`, the aria-live region) and by the deployed
axe checks in the AT7 smoke run.

### AT6 · dogfood on TabQuest's own UI — scoped CI run PASS; the unscoped public run is INCONCLUSIVE by design

```sh
node packages/cli/dist/bin.js explore tasks/tabquest-ui.task.json \
  --base https://haadesx.github.io/Kiroween26/ --out /tmp/vr-dogfood.json
# exit 3
stats: 16 macro states · 368 nodes · 15662 presses · 235490 ms · truncated
findings: 2
  completed — Task completed keyboard-only in 5 key presses.
  focus-lost — Exploration stopped at an iframe boundary: Tab left focus on 'Cursed Checkout fixture —
    press Tab to walk it with your own keyboard' iframe, but the recorder cannot see inside the iframe;
    whether focus moved is indeterminate, so a trap or blocked verdict there would be unproven.
INCONCLUSIVE: the run was truncated before a verdict could be proven (no trap or blocked finding in the
partial graph). Raise the bounds or remove the obstruction and run again.
```

This is **the explorer behaving correctly**, not a regression. The UI ships "Possess the wisp", which
embeds the cursed fixture in a **same-origin iframe**. Focus can leave the document into that iframe and
the recorder cannot see where it lands, so a verdict about that region would be unproven. The explorer
therefore stops at the boundary, records the `focus-lost` explanation above, marks the trace truncated and
exits **3** (inconclusive) rather than guessing. That is the honest answer for an *unscoped* run.

The **CI dogfood** (PR [#134](https://github.com/Haadesx/Kiroween26/pull/134), `scripts/dogfood.mjs`)
handles it properly: it serves a throwaway copy of the built site with only the embedded fixture's iframe
hidden, and audits that. It passes untruncated on both the commit verified here and the latest dev tip —
[run 47011242598](https://github.com/Haadesx/Kiroween26/actions/runs/47011242598) at `891294c` and
[run 47013457419](https://github.com/Haadesx/Kiroween26/actions/runs/47013457419) at `c5d3f75`:

```
stats: 8 macro states · 176 nodes · 6491 presses · 125867 ms
findings: 1
  completed — Task completed keyboard-only in 5 key presses.
```

No `truncated` marker, no `focus-lost`, and the scoped audit **reported no trap or blocked finding with the
tested keys** — it is a bounded audit, not a proof of exhaustive coverage. It takes about 108–148 s across
the recent dev runs. The manual command above is kept because it documents the boundary behaviour; the CI
path is the AT6 evidence.

### AT7 · deployed site serves the golden traces and the fixture URLs — PASS (20/20)

```sh
node scripts/smoke-deployed.mjs
PASS  app responds 200 — 200
PASS  app renders its heading
PASS  task picker lists 3 tasks — cursed-checkout,cursed-checkout-fixed,haunted-settings
PASS  task "cursed-checkout" shows a trace (5 steps) or "Not recorded yet"
PASS  task "cursed-checkout-fixed" shows a trace (7 steps) or "Not recorded yet"
PASS  task "haunted-settings" shows a trace (2 steps) or "Not recorded yet"
PASS  axe serious/critical = 0 on the app
PASS  Cursed Checkout responds 200 — 200
PASS  Cursed Checkout renders "Your cart" — Your cart
PASS  axe serious/critical = 0 on Cursed Checkout
PASS  Cursed Checkout (fixed) responds 200 — 200
PASS  Cursed Checkout (fixed) renders "Your cart" — Your cart
PASS  axe serious/critical = 0 on Cursed Checkout (fixed)
PASS  Haunted Settings responds 200 — 200
PASS  Haunted Settings renders "Account settings" — Account settings
PASS  axe serious/critical = 0 on Haunted Settings
PASS  Export test is enabled
PASS  Export test downloads a .spec.ts — cursed-checkout.spec.ts
PASS  the downloaded file is a Playwright spec — 2122 bytes
PASS  no console errors across the run
20/20 checks passed
```

The three `shows a trace` lines matter: the deployed bundle now carries the golden traces (5, 7 and 2
steps), not the hand-written sample, so the hosted demo replays real recordings. This is AT7's evidence:
the static deploy, with no backend, serves the three fixture URLs and the recorded traces.

### AT8 · property-based tests — PASS

```sh
pnpm --filter @tabquest/core test
 Test Files  5 passed (5)
      Tests  52 passed (52)
```

### AT9 · fresh clone at `891294c` — PASS

```sh
git clone https://github.com/Haadesx/Kiroween26 /tmp/tq-verify-final
git -C /tmp/tq-verify-final checkout dev        # 891294c
pnpm --dir /tmp/tq-verify-final i --frozen-lockfile
pnpm --dir /tmp/tq-verify-final exec playwright install chromium
E2E_FIXTURES_PORT=47573 E2E_WEB_PORT=47574 \
  pnpm --dir /tmp/tq-verify-final run verify:p1
```

```
packages/core test:       Tests  52 passed (52)
apps/web test:            Tests  254 passed (254)
packages/explorer test:   Tests  91 passed (91)
packages/cli test:        Tests  49 passed (49)
scripts test:             Tests  29 passed (29)
provenance: 568 commits in 34a0c0d..HEAD, 51 KIRO_LOG rows
provenance: 0 failure(s), 156 warning(s), 54 kiro commit(s), 156 without a trailer block
contracts OK (3348fc169138)
.kiro is tracked (6 paths not ignored)
ok traces/golden/*.trace.json, traces/sample/*, tasks/*
apps/fixtures test:e2e:   12 passed (3.2s)
apps/web test:e2e:        45 passed (29.1s)
EXIT=0
```

### Result at `891294c`

**AT6 passed with the UI tests and the scoped CI Dogfood. AT7 passed the deployed smoke (20/20). The
supplemental audit of the full public UI is inconclusive by design at the iframe boundary (exit 3).**
AT1–AT5, AT8 and AT9 also pass. The production verdicts the demo depends on are intact — cursed is one trap
plus a blocked goal, the fixed checkout completes in seven keys, Haunted Settings is an intentional loop
with a completion — and the scoped host self-audit passes on the copy CI builds
([#134](https://github.com/Haadesx/Kiroween26/pull/134), [run 47013457419](https://github.com/Haadesx/Kiroween26/actions/runs/47013457419)).

## Final run — deployed site + fresh clone at `ad78a9c` (2026-12-02)

Pages deploy run `46867985408` for `ad78a9c`: **success**.
`https://haadesx.github.io/Kiroween26/` and `/fixtures/cursed-checkout/` both return 200.

### AT1–AT4 · deployed fixtures — PASS

```sh
cd packages/explorer
TABQUEST_BASE_URL=https://haadesx.github.io/Kiroween26/fixtures/ \
  pnpm exec vitest run test/acceptance --no-file-parallelism --reporter=verbose
```

```
 ✓ AT4 cursed-checkout: 5 runs give identical node, edge and finding sets 98392ms
 ✓ AT4 haunted-settings: 5 runs give identical node, edge and finding sets 26323ms
 ✓ AT4 cursed-checkout-fixed: 5 runs give identical node, edge and finding sets 285783ms
 ✓ AT3 completes keyboard-only with zero trap/blocked findings 57082ms
 ✓ AT1 one trap in "Join the Coven", replayable in ≤15 keys, inside 90 s and not truncated 20551ms
 ✓ AT2 intentional-loop, zero traps, completed replay reveals "Settings saved" 5404ms
 Test Files  4 passed (4)
      Tests  6 passed (6)
   Duration  495.24s (tests 100%)
```

### AT5 · deployed fixtures — PASS

The published golden (`traces/golden/cursed-checkout.trace.json`) generates **1 test**. Against the
deployed fixtures, `cursed` exits 1 (`expect(dialog).toBeHidden()` fails) and
`TABQUEST_TASK_URL=https://haadesx.github.io/Kiroween26/fixtures/cursed-checkout/?fixed=1` exits 0
with `1 passed`.

### AT6/AT7 · deployed UI — PASS

`node scripts/smoke-deployed.mjs` → **20/20** checks: the app and all three fixtures respond and
render, axe serious/critical = 0, the Export test is enabled and downloads a Playwright spec, and the
run has no console errors.

Deployed dogfood:

```sh
node packages/cli/dist/bin.js explore tasks/tabquest-ui.task.json \
  --base https://haadesx.github.io/Kiroween26/ --out .tmp-dogfood-final/tabquest-ui.trace.json
stats: 8 macro states · 160 nodes · 5361 presses · 130338 ms
findings: 1
  completed — Task completed keyboard-only in 5 key presses.
```

`truncated: false`, **zero trap/blocked**, exit 0. The 300 s task budget from
[#97](https://github.com/Haadesx/Kiroween26/pull/97) is what lets the deployed run finish.

### AT8 · property-based tests — PASS

```sh
pnpm --filter @tabquest/core test
 Test Files  3 passed (3)
      Tests  26 passed (26)
```

`NUM_RUNS = 200`. Written by `hades-ds-core` (DeepSeek, `Built-With: deepseek`), not by Kiro; the
Kiro artefacts are the `docs/KIRO_LOG.md` rows.

### AT9 · fresh clone at `ad78a9c` — PASS

```sh
git clone https://github.com/Haadesx/Kiroween26 && cd Kiroween26 && git checkout dev
pnpm i --frozen-lockfile
pnpm exec playwright install chromium
E2E_FIXTURES_PORT=47373 E2E_WEB_PORT=47374 pnpm verify:p1
```

```
packages/core test:       Tests  26 passed (26)
apps/web test:            Tests  148 passed (148)
packages/explorer test:   Tests  58 passed (58)
packages/cli test:        Tests  27 passed (27)
scripts test:             Tests  29 passed (29)
provenance: 0 failure(s), 10 KIRO_LOG rows, 8 kiro commits
contracts OK (3348fc169138)
.kiro is tracked (6 paths not ignored)
ok traces/golden/*.trace.json, traces/sample/*, tasks/*
apps/fixtures test:e2e:   11 passed (3.3s)
apps/web test:e2e:        22 passed + 1 skipped (the "task has no recording" case)
EXIT=0
```

`gh api repos/Haadesx/Kiroween26 --jq .license.spdx_id` → `MIT`; `git check-ignore .kiro` → no output,
exit 1.

**Result at `ad78a9c`: AT1–AT9 PASS.** The one conditional skip is the "task has no recording" case,
which cannot exist while all three tasks have goldens; it is not a disabled test.

## Current status (re-run on `dev` `6afca05`, after #83 and #65)

The dated evidence below is the `1ddd476` snapshot. This re-run checks the current release:

- AT1–AT4: **PASS** — `test:acceptance` 6/6 in 467.55 s (AT1 18.6 s, AT2 4.9 s, AT3 53.2 s,
  AT4 98.5/25.0/265.9 s).
- `pnpm verify` (`E2E_FIXTURES_PORT=47913 E2E_WEB_PORT=47914`): **PASS**, exit 0 — core 26, web 100,
  explorer 58, cli 27, scripts 29, fixtures e2e 11, web e2e 19 passed + 1 conditionally skipped;
  provenance 0 failures; contracts/`.kiro`/schema ok. The show-fix test now passes (#83); the skip is
  the "task has no recording" case, which no longer exists because all three tasks have goldens (a
  conditional skip inside the test, not a disabled test).
- Dogfood: **FAIL** on this head — `node scripts/dogfood.mjs` exits 1 with
  `stats: 8 macro states · 141 nodes · 3428 presses · 90011 ms · truncated`; the script rejects the
  truncated run. The task-budget fix is on `wp/dogfood-budget` (not merged yet).
- Deployed smoke: **PASS** (20/20; the live Pages site).

So the current release passes every gate except the dogfood budget, which is being fixed separately.

## AT1–AT4 · bounded explorer on the real fixtures — PASS

Command:

```sh
pnpm --filter @tabquest/explorer test:acceptance
```

The harness builds the fixtures, serves them on a free port, runs Vitest, and stops the server.

```
 ✓ AT4 — determinism > cursed-checkout: 5 runs give identical node, edge and finding sets 93082ms
 ✓ AT4 — determinism > haunted-settings: 5 runs give identical node, edge and finding sets 23301ms
 ✓ AT4 — determinism > cursed-checkout-fixed: 5 runs give identical node, edge and finding sets 269785ms
 ✓ AT3 — Cursed Checkout (?fixed=1) > completes keyboard-only with zero trap/blocked findings 56317ms
 ✓ AT1 — Cursed Checkout > is one trap in "Join the Coven", replayable in ≤15 keys, inside 90 s and not truncated 19038ms
 ✓ AT2 — Haunted Settings > is an intentional-loop with zero traps, and its completed replay reveals "Settings saved" 5047ms
 Test Files  4 passed (4)
      Tests  6 passed (6)
   Duration  468.21s (tests 100%)
```

- AT1: exactly one `trap`, container `"Join the Coven"`, replay `Shift+Tab, Enter` (2 keys), replayed in a fresh context and held for four more Tabs plus Escape; `stats.truncated === false`; 19 s. The also-reached fake "Place order" is one `blocked` finding, which AT1 allows.
- AT2: one `intentional-loop` in `"Choose your familiar"`, zero `trap`; the completed replay turns the page from no "Settings saved" to showing it.
- AT3: `completed` in 7 keys, zero `trap`/`blocked`, not truncated, and the replay reaches "Order placed" in a fresh context.
- AT4: five runs per task give identical node, edge and finding sets; each run must be untruncated before it is compared.

## AT5 · the exported spec is red on cursed, green on fixed — PASS (published golden trace)

Command (from the same clone, which includes the CI goldens):

```sh
# Serve the built fixtures on a free 47xxx port (the acceptance harness stopped its own preview).
pnpm --filter @tabquest/fixtures exec vite preview --port 47915 --strictPort --bypass-lock &
server=$!
for i in $(seq 1 40); do curl -fsS -o /dev/null http://localhost:47915/ && break; sleep 0.5; done

node packages/cli/dist/bin.js codegen traces/golden/cursed-checkout.trace.json --out .tmp-at5g
# 1 generated test: "trap: dialog 'Join the Coven' can be left with Escape"
TABQUEST_BASE_URL=http://localhost:47915/ \
  pnpm exec playwright test .tmp-at5g/cursed-checkout.spec.ts --reporter=list
TABQUEST_BASE_URL=http://localhost:47915/ \
  TABQUEST_TASK_URL='http://localhost:47915/cursed-checkout/?fixed=1' \
  pnpm exec playwright test .tmp-at5g/cursed-checkout.spec.ts --reporter=list

kill "$server"
```

```
cursed-exit=1
  ✘ 1 … trap: dialog 'Join the Coven' can be left with Escape (5.2s)
    Error: expect(locator).toBeHidden() failed
    > 43 |   await expect(dialog).toBeHidden();
  1 failed

fixed-exit=0
  ✓ 1 … trap: dialog 'Join the Coven' can be left with Escape (217ms)
  1 passed
```

The published golden's findings produce **1 generated test** (the trap). The historical 4-test run
quoted in #52 predates the golden trace; a fresh explore of the same task also produces this 1-test
spec (verified separately: 19.0 s, 8 macros / 36 nodes / 784 presses, exactly one trap and one
blocked). The generated test asserts the desired behaviour, so it fails against the cursed page and
passes once `?fixed=1` is used.

## AT6 · UI keyboard-only, axe, reduced motion, live region at `1ddd476` — 18/19 web e2e, 11/11 fixtures e2e; 1 stale test (fixed in the final run above)

Commands: `pnpm verify` (web and fixtures e2e suites) and the dogfood script.

```
apps/fixtures test:e2e:  11 passed
apps/web test:e2e:       18 passed, 1 failed
```

The one failure is `apps/web/tests/show-fix.pw.ts:33`:

```
✘ show fix: announces the switch, parks focus on the picker, and can go back
  Error: expect(locator).toBeVisible() failed
  Locator: getByTestId('back-to-recorded-task')
  Error: element(s) not found
```

This is a **stale test, not a product regression**: `back-to-recorded-task` only renders when the
switched-to task has no recording, and CI has now committed golden traces for all three tasks, so the
fixed checkout correctly has no "back" button. The fix is on `wp/a11y-showfix`; AT6 should be re-run
after it merges. The rest of AT6 is covered by the web e2e suite (keyboard-only controls, axe
serious/critical = 0 in both themes, reduced motion, aria-live announcements, focus visibility) and the
fixtures axe suite.

Dogfood: **PASS**, run from `wp/wp11-dogfood @ 44476a8` because `scripts/dogfood.mjs` is not on `dev`
at this SHA:

```
dogfood: http://127.0.0.1:4275/ is serving apps/web/dist
stats: 6 macro states · 108 nodes · 2900 presses · 85769 ms
findings: 1
  completed — Task completed keyboard-only in 5 key presses.
dogfood: 1 finding(s), 86450ms, trace traces/dogfood/tabquest-ui.trace.json
EXIT=0
```

The dogfood run finds the UI completable by keyboard with **zero trap/blocked** findings. The 86 s
run is inside the task's 90 s budget but close to it. **Dev's dogfood CI is currently red**: the run
truncates at the 90 s bound once the golden traces are bundled. `a11y-audit` is fixing the task budget
on `wp/dogfood-budget`; re-run the dogfood from `dev` after that merges.

## AT7 · deployed smoke — PASS

```sh
node scripts/smoke-deployed.mjs
smoke: https://haadesx.github.io/Kiroween26/
20/20 checks passed
```

It checks the app and all three fixtures respond and render, axe serious/critical = 0, the Export test
button is enabled and downloads a Playwright spec, and the run has no console errors. The site loads
the bundled traces with no backend.

## AT8 · property-based tests (fast-check, ≥200 runs) — PASS

```sh
pnpm --filter @tabquest/core test
 Test Files  3 passed (3)
      Tests  26 passed (26)
```

`packages/core/src/pbt.test.ts` runs fast-check with `NUM_RUNS = 200` (see
`packages/core/src/test-arbitraries.ts`): `stateHash` determinism and sensitivity, SCC vs brute-force
reachability, replay correctness, and the trap/exit properties.

Provenance, stated plainly: this suite was written by `hades-ds-core` (DeepSeek,
`Built-With: deepseek`), not by Kiro. The only Kiro-authored artefacts in this repository are the
`docs/KIRO_LOG.md` rows (the teammate's kiro-cli + Playwright MCP session); the PBT and the rest of
`packages/core` are DeepSeek work and are described that way here.

## AT9 · compliance and provenance at `1ddd476` — PARTIAL (fixed in the final run above)

| check                           | command                                                 | result                                                                                  |
| ------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| MIT licence detected            | `gh api repos/Haadesx/Kiroween26 --jq .license.spdx_id` | `MIT`                                                                                   |
| `.kiro` not ignored             | `git check-ignore .kiro`                                | no output, exit 1                                                                       |
| README run + judge instructions | `README.md`                                             | quickstart, `pnpm verify`, codegen red/green demo present                               |
| KIRO_LOG rows match trailers    | `node scripts/check-provenance.mjs`                     | `0 failure(s)`, 1 KIRO_LOG row, 1 Kiro commit                                           |
| fresh clone passes the gate     | `pnpm verify`                                           | **FAIL** — exit 1 on the stale `show-fix.pw.ts` test; every other gate is green (below) |

Green parts of the fresh-clone `pnpm verify`:

```
packages/core test:       Tests  26 passed (26)
apps/web test:            Tests  95 passed (95)
packages/explorer test:   Tests  58 passed (58)
packages/cli test:        Tests  27 passed (27)
scripts test:             Tests  29 passed (29)
contracts OK (3348fc169138)
.kiro is tracked (6 paths not ignored)
provenance: 0 failure(s), 112 warning(s), 1 kiro commit(s)
ok traces/golden/*.trace.json, traces/sample/*, tasks/*
apps/fixtures test:e2e:   11 passed
```

The only failing gate is the stale `show-fix.pw.ts` above, so a fresh clone does **not** currently pass
`pnpm verify` end to end. That is stated here rather than hidden; it is a test fixture assumption, not a
product bug, and the fix is in flight on `wp/a11y-showfix`.

## Gaps and honest limits

- `pnpm verify` is red on this SHA because of one stale web e2e test; everything else in the gate is
  green. Re-run after `wp/a11y-showfix` merges.
- `scripts/dogfood.mjs` is not on `dev` at this SHA (G-31 is still on `wp/wp11-dogfood`, no PR yet), so
  the dev clone cannot run it. The result above is from that branch at `44476a8`; re-run it from `dev`
  once G-31 merges. Separately, dev's dogfood CI is currently red: the run truncates at the 90 s bound
  once the golden traces are bundled (`wp/dogfood-budget` is raising the task budget).
- Timings are from a warm macOS machine; the Linux CI runner is the place to confirm the explorer's
  90 s budget and the golden job's 30-minute cap.
- The local Node is v26.13.0; CI and the README target Node 22+. Nothing in the suite depends on a
  Node 26-only feature, but the fresh-clone result on Node 22 is the CI run, not this report.
