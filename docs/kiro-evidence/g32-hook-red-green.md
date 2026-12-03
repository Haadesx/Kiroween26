# G-32 / G-39 · Kiro hook red → green, recorded

**Kiro CLI 3.8.1 (V3, full-screen TUI)** on Hades's Mac, Builder ID shared by the teammate, operated by `hades-kiro`.
Agent: `.kiro/agents/trap-fix-runner.json` (reads the repo, writes only `apps/fixtures/src/cursed-checkout/fixed.ts`,
no shell, so the fix cannot come from git history). Model `claude-sonnet-5.5`. Session
`sess_f3c7c490-a78c-46a4-a363-7444646cb71c`, 2026-12-03 00:24–00:29 ET, 2.02 credits.

Hook: `.kiro/hooks/fixture-replay.json` (`PostFileSave`, matcher `apps/fixtures/`), which runs
`pnpm -s hook:fixture-replay` → `scripts/hook-replay.mjs` → `tabquest replay traces/golden --diff-only` against the
fixtures dev server on :4173, and appends its own output and exit code to `.hook-runs/fixture-replay.log`.

Recording: [`g32-red-green.cast`](g32-red-green.cast) (asciinema v2, 160×45, 5 min). Play it with `asciinema play`.

## The three phases

1. **Green baseline.** Kiro re-saves `fixed.ts` unchanged → hook `exit 0`, all identical.
2. **Red.** Kiro removes only the Escape-closes-the-promo branch (Requirement 5.1, task 3.2) → hook `exit 1`,
   `DIFFERENT`. The fixed page's fresh graph no longer matches its golden trace: the Escape route out of the promo
   is gone, so the replay's edges and steps change. It is not a trap again: the fresh findings are still
   `completed` and `intentional-loop`, because Enter on the Close button still leaves the promo. The hook caught
   the missing Escape route, which is exactly the regression Requirement 5.1 forbids.
3. **Back to green.** Kiro executes tasks 3.2 and 3.3 from `bugfix.md` / `design.md` and writes the branch back
   (commit ce05cc0, `Built-With: kiro-spec`) → hook `exit 0`, all identical.

## The hook's own log, verbatim (.hook-runs/fixture-replay.log)

```
=== 2026-12-03T05:24:33.888Z → 2026-12-03T05:26:00.854Z · exit 0 ===
trace /Volumes/Auxilary/Side_Projects/Kiroween_26-wt/kiro-run/traces/golden/cursed-checkout-fixed.trace.json
  task: cursed-checkout-fixed
  nodes: 95 recorded, 95 fresh
  edges: 473 recorded, 473 fresh
  findings: 2 recorded, 2 fresh
  steps: 7 recorded, 7 fresh
  identical

trace /Volumes/Auxilary/Side_Projects/Kiroween_26-wt/kiro-run/traces/golden/cursed-checkout.trace.json
  task: cursed-checkout
  nodes: 36 recorded, 36 fresh
  edges: 180 recorded, 180 fresh
  findings: 2 recorded, 2 fresh
  steps: 5 recorded, 5 fresh
  identical

trace /Volumes/Auxilary/Side_Projects/Kiroween_26-wt/kiro-run/traces/golden/haunted-settings.trace.json
  task: haunted-settings
  nodes: 13 recorded, 13 fresh
  edges: 63 recorded, 63 fresh
  findings: 2 recorded, 2 fresh
  steps: 2 recorded, 2 fresh
  identical

3 traces replayed · all identical

=== 2026-12-03T05:26:06.802Z → 2026-12-03T05:27:36.405Z · exit 1 ===
trace /Volumes/Auxilary/Side_Projects/Kiroween_26-wt/kiro-run/traces/golden/cursed-checkout-fixed.trace.json
  task: cursed-checkout-fixed
  nodes: 95 recorded, 95 fresh
  edges: 473 recorded, 473 fresh
    - 0f4c59e3#0 --Escape--> 60f79d35#0
    - 0f4c59e3#1 --Escape--> 60f79d35#0
    - 0f4c59e3#2 --Escape--> 60f79d35#0
    - 1710cc15#0 --Escape--> 12bd43e0#0
    - 1710cc15#1 --Escape--> 12bd43e0#0
    - 1710cc15#2 --Escape--> 12bd43e0#0
    - 4b83082d#0 --Escape--> 5eaef0fc#0
    - 4b83082d#1 --Escape--> 5eaef0fc#0
    … 40 more
  findings: 2 recorded, 2 fresh
    - completed: Task completed keyboard-only in 7 key presses.
    - intentional-loop: Focus loops inside dialog 'Join the Coven', but Escape on 'Email' textbox gives a route to page-level focus or the goal — a focus loop isn't a trap if you can leave.
    + completed: Task completed keyboard-only in 8 key presses.
    + intentional-loop: Focus loops inside dialog 'Join the Coven', but Enter on 'Close' button gives a route to page-level focus or the goal — a focus loop isn't a trap if you can leave.
  steps: 7 recorded, 8 fresh
    - #3 Escape → 60f79d35#0
    - #4 Tab → 60f79d35#1
    - #5 Tab → 60f79d35#2
    - #6 Tab → 60f79d35#3
    - #7 Enter → 38b62b2c#0
    + #3 Shift+Tab → f55a9329#2
    + #4 Enter → 60f79d35#0
    + #5 Tab → 60f79d35#1
    … 3 more
  DIFFERENT

trace /Volumes/Auxilary/Side_Projects/Kiroween_26-wt/kiro-run/traces/golden/cursed-checkout.trace.json
  task: cursed-checkout
  nodes: 36 recorded, 36 fresh
  edges: 180 recorded, 180 fresh
  findings: 2 recorded, 2 fresh
  steps: 5 recorded, 5 fresh
  identical

trace /Volumes/Auxilary/Side_Projects/Kiroween_26-wt/kiro-run/traces/golden/haunted-settings.trace.json
  task: haunted-settings
  nodes: 13 recorded, 13 fresh
  edges: 63 recorded, 63 fresh
  findings: 2 recorded, 2 fresh
  steps: 2 recorded, 2 fresh
  identical

3 traces replayed · differences found

=== 2026-12-03T05:27:47.986Z → 2026-12-03T05:29:15.233Z · exit 0 ===
trace /Volumes/Auxilary/Side_Projects/Kiroween_26-wt/kiro-run/traces/golden/cursed-checkout-fixed.trace.json
  task: cursed-checkout-fixed
  nodes: 95 recorded, 95 fresh
  edges: 473 recorded, 473 fresh
  findings: 2 recorded, 2 fresh
  steps: 7 recorded, 7 fresh
  identical

trace /Volumes/Auxilary/Side_Projects/Kiroween_26-wt/kiro-run/traces/golden/cursed-checkout.trace.json
  task: cursed-checkout
  nodes: 36 recorded, 36 fresh
  edges: 180 recorded, 180 fresh
  findings: 2 recorded, 2 fresh
  steps: 5 recorded, 5 fresh
  identical

trace /Volumes/Auxilary/Side_Projects/Kiroween_26-wt/kiro-run/traces/golden/haunted-settings.trace.json
  task: haunted-settings
  nodes: 13 recorded, 13 fresh
  edges: 63 recorded, 63 fresh
  findings: 2 recorded, 2 fresh
  steps: 2 recorded, 2 fresh
  identical

3 traces replayed · all identical
```

## What it took (dead ends, recorded so nobody repeats them)

- Kiro CLI 2.37 could not load the repo's v3 agents; `kiro-cli update --rollout` installed 3.8.1, and agents/hooks load only with `--trust-workspace`.
- The hook could never go green: `replay` exits 1 on any trap verdict and the cursed golden is a trap by design. Kiro added `--diff-only` spec-first (125b5f1).
- Kiro records that a hook ran (`ContextualHookInvoked … completed`) but not its output or exit code, so `scripts/hook-replay.mjs` logs both.
- `--trust-tools` does not apply in the TUI; the `trap-fix-runner` agent's `fs_write` rule on one file removes the approval prompt.
- The repo is on an external volume where file events do not reach Vite; the dev server ran with polling and HMR off
  (an HMR reload mid-replay crashed one take with exit 2). Takes 2 and 3 are not evidence; take 4 is.
