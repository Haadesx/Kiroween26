# Use TabQuest in your CI

TabQuest ships a composite GitHub Action at the root of this repository. It explores your own task
files with real Playwright keystrokes (Tab, Shift+Tab, Enter, Space, Escape) against a URL you give
it, and fails the step when it finds a keyboard trap or a blocked task.

This is a bounded keyboard audit. It is not WCAG certification, and it only reports on the states it
reached within the explorer bounds.

## Quick start

Describe each journey as a task file (see `tasks/*.task.json` in this repo). `startUrl` is a path
that is resolved under `base-url`. Then add one step after your preview deploy:

```yaml
jobs:
  keyboard-audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      # ... build and deploy a preview, or start your app and wait for it ...
      - uses: Haadesx/Kiroween26@<ref>
        with:
          tasks: 'a11y/*.task.json'
          base-url: ${{ steps.deploy.outputs.url }}
          fail-on: 'trap,blocked'
```

Use a tag or commit SHA for `<ref>`. The runner must be Linux (`ubuntu-latest`), because Chromium and
its system packages are installed with `playwright install --with-deps`.

## Inputs

| Input | Required | Default | Meaning |
| --- | --- | --- | --- |
| `tasks` | yes | | Glob(s) of task files in your repo, separated by spaces or newlines. `**` works. |
| `base-url` | yes | | Base URL that each task's `startUrl` is resolved under. |
| `fail-on` | no | `trap,blocked` | Finding kinds that fail the step: any of `trap`, `blocked`, `intentional-loop`, `completed`, `focus-lost`. An unknown kind is an error. |
| `output-dir` | no | `tabquest-results` | Where traces, generated tests and the summary are written. |
| `artifact-name` | no | `tabquest-results` | Artifact name. Give each use of the action in one run a different name. |

## Outputs

| Output | Meaning |
| --- | --- |
| `traps` | Number of `trap` findings across all matched tasks. |
| `blocked` | Number of `blocked` findings across all matched tasks. |
| `summary-path` | Path of the markdown summary, which is also written to the job summary. |

## What it does

1. Installs Node 22 and pnpm, then installs and builds TabQuest from the action's own checkout, and
   installs Chromium.
2. For each matched task runs `tabquest explore <task> --base <base-url> --out <output-dir>/<id>.trace.json`
   and then `tabquest codegen`, which writes `<output-dir>/tests/<id>.spec.ts`.
3. Writes a job summary: one table row per task, and under it each finding's kind, where it
   happened and TabQuest's plain-language explanation from the trace.
4. Uploads the traces, generated Playwright tests and summary as one artifact.
5. Fails the step if any finding kind is in `fail-on`. A task that crashes (CLI exit code 2), a trace
   that cannot be read, or a `tasks` glob that matches nothing always fails, whatever `fail-on` says.

Exit codes of `tabquest explore` are 0 (no trap or blocked finding), 1 (trap or blocked), 2
(usage error or crash) and 3 (truncated without a verdict, reported as INCONCLUSIVE). The action
never invents a result: every trace comes from the real CLI.

## Developing the action

The aggregation lives in `scripts/action/summarize.mjs` (no dependencies). Run its tests with
`node --test scripts/action/`. The workflow `.github/workflows/action-dogfood.yml` runs the action
against the deployed fixtures: the cursed checkout must fail with at least one trap, and the fixed
checkout plus Haunted Settings must pass.
