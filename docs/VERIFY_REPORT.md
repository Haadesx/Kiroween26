# Verification report — fresh clone of `dev`

Date: 2026-12-02 (America/New_York)
Verified commit: `1ddd476e9a183f067ab2fde087744c4f6c8fd380` (`dev`)
Clone: `git clone https://github.com/Haadesx/Kiroween26 && git checkout dev` into a new directory
Machine: macOS (darwin arm64), no CI runner

| tool | version |
|---|---|
| Node | v26.13.0 |
| pnpm | 10.27.0 |
| Playwright | 1.65.2 |
| Chromium | 159.0.8154.6 (Playwright's bundled build) |

Setup, exactly as a judge would run it:

```sh
git clone https://github.com/Haadesx/Kiroween26
cd Kiroween26 && git checkout dev
pnpm i --frozen-lockfile
pnpm exec playwright install chromium
pnpm build
E2E_FIXTURES_PORT=47913 E2E_WEB_PORT=47914 pnpm verify
```

`dev` moves while this report is being written; everything below was measured on the SHA above.
The first CI-recorded golden traces (`traces/golden/*.trace.json`) are part of this clone.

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

## AT6 · UI keyboard-only, axe, reduced motion, live region — 18/19 web e2e, 11/11 fixtures e2e; 1 stale test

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

## AT8 · Kiro-authored PBT — PASS

```sh
pnpm --filter @tabquest/core test
 Test Files  3 passed (3)
      Tests  26 passed (26)
```

`packages/core/src/pbt.test.ts` runs fast-check with `NUM_RUNS = 200` (see
`packages/core/src/test-arbitraries.ts`): `stateHash` determinism and sensitivity, SCC vs brute-force
reachability, replay correctness, and the trap/exit properties.

## AT9 · compliance and provenance — PARTIAL: every check passes except the fresh-clone gate

| check | command | result |
|---|---|---|
| MIT licence detected | `gh api repos/Haadesx/Kiroween26 --jq .license.spdx_id` | `MIT` |
| `.kiro` not ignored | `git check-ignore .kiro` | no output, exit 1 |
| README run + judge instructions | `README.md` | quickstart, `pnpm verify`, codegen red/green demo present |
| KIRO_LOG rows match trailers | `node scripts/check-provenance.mjs` | `0 failure(s)`, 1 KIRO_LOG row, 1 Kiro commit |
| fresh clone passes the gate | `pnpm verify` | **FAIL** — exit 1 on the stale `show-fix.pw.ts` test; every other gate is green (below) |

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
