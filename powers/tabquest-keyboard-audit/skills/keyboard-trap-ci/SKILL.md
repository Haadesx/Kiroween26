---
name: keyboard-trap-ci
description: Add TabQuest's GitHub Action to a repo's CI so a pull request fails on keyboard traps and blocked tasks, and read the job summary and exit codes it produces.
---

# Keyboard trap check in CI

Use this when a user wants a keyboard-only audit to run on every pull request or deploy, instead of a one-off walk. The action runs TabQuest's real CLI (Playwright keystrokes: Tab, Shift+Tab, Enter, Space, Escape; Chromium only) against a URL, and fails the job when it finds a keyboard trap or a blocked task.

It is a bounded keyboard audit. It is not WCAG certification, and it reports only on the states it reached within the explorer bounds. Say so when you describe a green run. The job summary carries the same disclaimer.

For a one-off audit with no CI, use `keyboard-trap-audit`. For running the CLI from a checkout of the TabQuest repo, use `tabquest-cli`.

## What you need

- A runner on `ubuntu-latest` (or another Linux runner). The action installs Chromium and its system packages with `playwright install --with-deps`, so Windows and macOS runners are not supported.
- A URL the runner can reach: a preview deploy, or a server you started earlier in the same job.
- One task file per user journey, committed in the repo that uses the action.
- `actions/checkout` before the action, so the task files exist in the workspace.

## Minimal workflow

```yaml
name: Keyboard audit
on: pull_request

jobs:
  keyboard-audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      # Build and deploy a preview, or start your app and wait for it. This step must
      # expose the base URL as an output.
      - name: Deploy preview
        id: deploy
        run: echo "url=https://preview.example.test" >> "$GITHUB_OUTPUT"   # replace with your real deploy step

      - uses: Haadesx/Kiroween26@<ref>
        with:
          tasks: 'a11y/*.task.json'
          base-url: ${{ steps.deploy.outputs.url }}
          fail-on: 'trap,blocked'
```

- Replace `<ref>` with a tag or a commit SHA. Pin it; do not leave it on a moving branch.
- `tasks` is one or more globs relative to the workspace, separated by spaces or newlines. `**` works. The action expands every pattern at once with Bash `nullglob` and checks the combined result. A wildcard that matches nothing is silently dropped, so if one pattern matches and another matches nothing, the step still runs and can pass without the second pattern's tasks. The step fails for "no task files matched" only when the whole input matches zero files. A listed literal path (no wildcard) that does not exist is not dropped: it becomes an error row (exit 2) and fails the step. If every critical task file must be enforced, list each one as a literal path instead of a wildcard.
- `base-url` is the URL each task's `startUrl` is resolved under.
- `fail-on` is a comma-separated list of finding kinds that fail the step. Allowed kinds: `trap`, `blocked`, `intentional-loop`, `completed`, `focus-lost`. The default is `trap,blocked`. An unknown kind is an error, so a typo cannot turn the gate off.
- Optional: `output-dir` (default `tabquest-results`) and `artifact-name` (default `tabquest-results`). If the workflow uses the action more than once, give each use its own `artifact-name` (and its own `output-dir`).
- Outputs: `traps` and `blocked` (counts across all matched tasks) and `summary-path` (the markdown summary).

The action reads pnpm's version from its own checkout, not from the caller's `package.json`, so the consuming repo can use any package manager.

## Write a task file

A task is a completion predicate, not a rule list. Copy the shape of `tasks/*.task.json` in the TabQuest repo:

```json
{
  "id": "checkout",
  "title": "Checkout: reach 'Order placed'",
  "startUrl": "/checkout/",
  "goal": { "type": "textVisible", "text": "Order placed" },
  "keys": ["Tab", "Shift+Tab", "Enter", "Space", "Escape"],
  "bounds": { "maxMacroStates": 40, "maxTabRing": 80, "maxDepth": 25, "timeoutMs": 90000 }
}
```

- `id` names the trace file (`<id>.trace.json`) and the generated test (`<id>.spec.ts`). It must be a non-empty string of letters, digits, `.`, `_` or `-`, and unique across all matched task files. A bad or duplicate id is an error that fails the step.
- `startUrl` is a path, resolved under the action's `base-url`.
- `goal` is what "the task is done" looks like. The shipped tasks use `{ "type": "textVisible", "text": "..." }`. Pick text that appears only after the journey really finishes.
- `keys` are the keys the explorer may press. `bounds` limits the exploration. Raising the bounds makes a run slower and less likely to be truncated; see the verdict rules below.
- Keep one file per journey so a failing journey is named in the summary.

## Read the job summary

The action writes the summary to the job summary page and to `<output-dir>/summary.md`. It contains:

1. A one-line verdict, **Passed** or **Failed**, with the trap and blocked counts and the finding kinds the gate fails on.
2. A bullet for each **Error** and each **Inconclusive** task, if any.
3. A table with one row per task: Task, Result, Traps, Blocked, Findings, Explored (states and presses, with "stopped at a bound" when the run was truncated).
4. A section per task listing each finding as Kind, Where (`page`, or `dialog "<name>"`) and What TabQuest observed. Those sentences come from the trace.

Result values in the table:

| Result | Meaning |
|--------|---------|
| `fail` | A finding's kind is in `fail-on` |
| `inconclusive` | The run was truncated or `tabquest explore` exited 3. Fails the gate |
| `error` | The explorer crashed, the trace was unreadable, or the task path or id was bad. Fails the gate |
| `pass` | There are findings, and none are in `fail-on` |
| `no findings` | The trace has no findings at all |

`pass` and `no findings` are results of the `fail-on` check. The gate does not require a `completed` finding. If a journey must be shown to finish by keyboard, open the trace in the artifact and check for a `completed` finding and `stats.truncated === false` before saying so.

The artifact holds the traces, the generated `@playwright/test` files (`tests/<id>.spec.ts`), `results.tsv` and the summary. To fix a trap, download it and use `keyboard-trap-fix`; the generated spec is the regression test for the fix.

## Exit codes and the gate

`tabquest explore` exits with one of these codes. The action records each one and decides pass or fail afterwards.

| Code | Meaning | Effect on the gate |
|------|---------|--------------------|
| 0 | No `trap` and no `blocked` finding | Passes, unless the trace is truncated |
| 1 | At least one `trap` or `blocked` finding | Fails if the kind is in `fail-on` |
| 2 | Usage error or crash | Always fails, whatever `fail-on` says |
| 3 | Inconclusive run | Always fails, whatever `fail-on` says |

An exit code above 3 is treated like 2.

Inconclusive fails the gate on purpose. A run that stopped at a bound (macro states, Tab ring, depth or timeout) saw only part of the page, so it cannot show that no keyboard trap exists. The action therefore fails a task whose trace has `stats.truncated: true` even when `tabquest explore` exited 0 and `fail-on` is empty of matching findings, and it fails any task that exited 3. The traces are still uploaded. When you see **Inconclusive**, narrow the task to a shorter journey or raise the `bounds` in the task file. Do not widen `fail-on` or ignore the failure to get a green run.

The job also fails when no task file matches `tasks`, when a listed task path does not exist, and when the summary step produces no verdict.

## Reporting to the user

- Quote the verdict, the Result per task, and the findings from the job summary or the trace. Do not estimate counts.
- A green run means no `fail-on` finding in the states the explorer reached. It does not mean the site is accessible or WCAG compliant, and it says nothing about pages or states no task covers.
- A red run is evidence to read, not an accusation. Open the failing task's findings, then fix with `keyboard-trap-fix` and re-run the workflow.
- Do not add the action to a repo without the user's approval, and point `base-url` only at sites the user owns or may test.
