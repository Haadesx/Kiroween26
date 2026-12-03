---
name: tabquest-cli
description: Run TabQuest's explorer from the repo for a deterministic, recorded keyboard audit, replay a trace, and generate a Playwright regression test for a finding.
---

# TabQuest CLI

Use this when you are inside a checkout of https://github.com/Haadesx/Kiroween26 and want a recorded audit instead of a manual MCP walk. The CLI drives real Playwright keystrokes (Tab, Shift+Tab, Enter, Space, Escape), Chromium only, and writes a trace.

## Prerequisites

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm exec playwright install chromium
```

The built entry point is `packages/cli/dist/bin.js`. Node 22 or newer.

## Task file

A task is a completion predicate, not a rule list. Shape, from `tasks/*.task.json`:

```json
{
  "id": "cursed-checkout",
  "title": "Cursed Checkout: reach 'Order placed'",
  "startUrl": "/cursed-checkout/",
  "goal": { "type": "textVisible", "text": "Order placed" },
  "keys": ["Tab", "Shift+Tab", "Enter", "Space", "Escape"],
  "bounds": { "maxMacroStates": 40, "maxTabRing": 80, "maxDepth": 25, "timeoutMs": 90000 }
}
```

`startUrl` is a path. The CLI resolves it against `--base`. The shipped tasks are `tasks/cursed-checkout.task.json`, `tasks/cursed-checkout-fixed.task.json` and `tasks/haunted-settings.task.json`.

## Explore

```bash
node packages/cli/dist/bin.js explore tasks/cursed-checkout.task.json --base <url> --out traces/run/cursed-checkout.trace.json
```

- `--base <url>` is the fixtures base URL. It defaults to `$TABQUEST_BASE_URL`, then the CLI's built-in default.
- `--out <trace.json>` writes the trace and creates parent folders. Without it the trace prints to stdout.
- `--headed` shows the browser.

## Replay

```bash
node packages/cli/dist/bin.js replay traces/run/cursed-checkout.trace.json --base <url> --fail-on-diff
```

Re-explores the trace's task and compares it with the recorded trace, a determinism check. `--fail-on-diff` makes a difference an error. A directory of traces is accepted. Replay exits 1 on a difference with `--fail-on-diff`, or when the fresh trace has a `trap` or `blocked` finding. Otherwise it exits 3 when a fresh run was truncated without a trap or blocked finding, and 0 when none was. Add `--diff-only` to judge drift alone: exit 1 when any trace differs, 3 when none differs and a fresh run was truncated, otherwise 0, and an unchanged `trap` or `blocked` finding no longer fails the run (a changed one is a difference). Use it for a trace of a page that is meant to stay broken (the Cursed Checkout golden). Exit 0 carries the same caveat as `explore`: it does not show that the task completes.

## Codegen

```bash
node packages/cli/dist/bin.js codegen traces/run/cursed-checkout.trace.json --out tests/generated
```

Writes `<task-id>.spec.ts`, a `@playwright/test` file that asserts the desired behaviour. It reads `TABQUEST_BASE_URL` (or `TABQUEST_TASK_URL`, which overrides it outright, for example `.../cursed-checkout/?fixed=1`). What it emits depends on the findings in the trace:

- **`trap` finding with a dialog container.** It always emits one Escape test, `trap: dialog '<name>' can be left with Escape`. The test replays the finding's keys, presses Escape, and requires the dialog to be hidden and focus to be back on the control that opened it. It emits a second, separate test, `trap: dialog '<name>' can be left with its close control`, only when the trace contains a `button` or `link` inside that dialog whose name starts with close, dismiss or cancel. That test Tabs to the control (at most 12 presses), presses Enter, and requires the same outcome. Each is its own test. Passing one says nothing about the other.
- **`trap` finding with no dialog container.** No test. It is written as a comment in the file.
- **`completed` finding.** One test, `goal: <predicate>`. It loads the start URL, replays the shortest `completed` finding's keys, and asserts the goal predicate (visible text, URL, or focus). Without a `completed` finding there is no recorded path, so no goal test is emitted, only a comment telling you to regenerate from the fixed trace.
- **Nothing testable** (only `blocked`, `focus-lost`, `intentional-loop`, or comments). The file holds one skipped placeholder test, and the CLI warns on stderr. A skipped test proves nothing about the page.

On the cursed checkout the generated trap tests fail, which is the point: they assert the behaviour that is missing. Its close "×" is a `<div>`, so the trace has no close control and no close-control test is generated there. The Escape test alone carries the red result. After the fix, re-run `explore` and regenerate from the new trace before judging the spec, and do not claim the suite passes unless you ran it.

## Exit codes

| Code | Meaning |
|------|---------|
| 0 | The trace has no `trap` and no `blocked` finding. This is not a success signal. |
| 1 | At least one `trap` or `blocked` finding |
| 2 | Usage error or crash (bad flag, missing file) |
| 3 | Truncated without a verdict: the run hit a bound and found no `trap` or `blocked` finding. Inconclusive, never clean |

The code comes from `exitCodeFor` in `packages/cli/src/traces.ts`: 1 when the trace has a `trap` or `blocked` finding, otherwise 3 when `trace.stats.truncated` is true, otherwise 0. A truncated run that already found a trap or blocked finding exits 1, so exit 1 does not tell you the run was complete either. The exit code never looks at whether the goal was reached: exit 0 can come from a trace with no `completed` finding. The classifier suppresses `trap` and `blocked` when the exploration hit a bound (timeout, maximum macro states, Tab ring or depth, or a probe replay that missed its source), because incomplete evidence is not proof that no exit exists.

Before you report anything, read the trace:

1. If `trace.stats.truncated` is `true`, the result is **inconclusive**. Never report it as "no trap". Say which bound was hit if you can tell, and re-run with a larger `bounds` value in the task file or report the limit.
2. If the task is expected to succeed (a fixed page, or the correct Haunted Settings dialog), require both `trace.stats.truncated === false` and a `completed` finding in `trace.findings`. Exit 0 alone is not enough. Without both, the run did not show that the task completes by keyboard.
3. Exit 1 is a result, not a failure of the tool. Read the findings before you report.

## After the run

Summarise from the trace: finding kind, the step that proves it, and the press count, taken from the trace and not estimated. Use the report shape in the `keyboard-trap-audit` skill and the same wording rules: bounded keyboard audit, not WCAG certification. Apply the fix with `keyboard-trap-fix` and re-run `explore`. The fix is shown only when the new trace has `stats.truncated === false`, a `completed` finding, and no `trap` or `blocked` finding. Exit 0 by itself does not show it. Quote `stats.truncated` in your report.

If `packages/cli/dist/bin.js` is missing, run `pnpm build` first. If you are not in the TabQuest repo, use the `keyboard-trap-audit` skill with the Playwright MCP instead.
