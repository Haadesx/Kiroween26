# Design Document

## Overview

A composite action that glues existing pieces together and keeps the one piece of real logic
(pass/fail and the report) in a small tested Node script.

```
caller workflow
  uses: Haadesx/Kiroween26@ref
    1 pnpm/action-setup (package_json_file = action_path/package.json)
    2 actions/setup-node 22
    3 pnpm install --frozen-lockfile --filter "@tabquest/cli..." ; pnpm --filter "@tabquest/cli..." build
    4 pnpm exec playwright install --with-deps chromium        (cwd packages/cli)
    5 explore-all.sh    -> <out>/<id>.trace.json, <out>/tests/<id>.spec.ts, <out>/results.tsv
    6 summarize.mjs     -> <out>/summary.md, $GITHUB_STEP_SUMMARY, $GITHUB_OUTPUT (traps, blocked, summary-path, failed)
    7 actions/upload-artifact@v4  (if: always())
    8 gate: fail if failed=true or no verdict (if: always())
```

Step 1 does not use `package_json_file`: in a composite action it does not resolve to the action's own
`package.json`, so a step reads `packageManager` from `${{ github.action_path }}/package.json` and passes
the version to `pnpm/action-setup` as `version`.

Installing with `--filter "@tabquest/cli..."` skips the web app and fixtures dependencies: the action
only needs the CLI and what it depends on (`core`, `explorer`).

## Components and interfaces

### `action.yml`

Inputs `tasks`, `base-url`, `fail-on` (default `trap,blocked`), `output-dir` (default
`tabquest-results`), `artifact-name` (default `tabquest-results`). Outputs `traps`, `blocked`,
`summary-path`, mapped from the `summarize` step. Every input reaches a shell through `env:`, never
interpolated into a script body, so an input cannot inject shell.

### `scripts/action/explore-all.sh`

Inputs by environment: `TQ_TASKS`, `TQ_BASE_URL`, `TQ_OUT_DIR`, `TQ_ACTION_PATH`. Expands the globs
with `globstar` + `nullglob`, reads each task `id` through `summarize.mjs id`, runs the CLI, and
appends `task TAB trace TAB explore-exit TAB codegen-exit` to `results.tsv`. It never exits non-zero
by itself: the exit codes are data for the summary script. The CLI is invoked from the caller's
workspace so task paths and `--out` are workspace-relative.

### `scripts/action/summarize.mjs`

Pure functions, exported and unit-tested; `main` is the only code that touches files.

| Function | Contract |
| --- | --- |
| `parseFailOn(text)` | split on commas/whitespace, lower-case, de-duplicate; throws on a value outside `FINDING_KINDS` |
| `shouldFail(findings, failOn)` | `findings.some(f => failOn.includes(f.kind))` |
| `parseResults(text)` | rows `{task, trace, exploreExit, codegenExit}`; throws on a malformed line |
| `collect(rows, loadTrace)` | per task: `{error}` for explore exit other than 0/1 or an unreadable trace, else `{id, title, findings, stats, codegenError}` |
| `evaluate(entries, failOn)` | `{traps, blocked, errors, failingKinds, failed}`; `failed = errors.length > 0 || shouldFail(all, failOn)`; zero entries is an error |
| `renderMarkdown(entries, failOn, verdict)` | the job summary |
| `cell(value)` | escape one table cell |

`FINDING_KINDS` duplicates the union in `types.ts` on purpose (the frozen contract is not imported
from a script that runs before anything is built). If the union ever changes, `parseFailOn` rejects
the new kind loudly rather than ignoring it.

CLI: `--results`, `--out`, `--fail-on`, `--no-exit-code`; subcommand `id <task.json>`. Exit 0 pass,
1 fail (unless `--no-exit-code`), 2 bad usage. The id must match `[A-Za-z0-9._-]+` because it becomes
a file name.

### Dogfood workflow

Three jobs: `unit` (`node --test scripts/action/*-test.mjs`), `expect-fail` and `expect-pass`, using
`uses: ./` against the deployed fixtures. `expect-fail` runs the action with `continue-on-error: true`
and asserts `steps.audit.outcome == 'failure'` and `traps >= 1`. Artifact names differ per job
because upload-artifact v4 rejects duplicate names within a run.

## Data models

`results.tsv` (tab separated, one line per matched task) and the existing `Trace`. No new
persistent format and no change to `types.ts` or the JSON schema.

## Error handling

| Situation | Behaviour |
| --- | --- |
| explore exit 2 | error entry, annotation, other tasks still run, gate fails |
| trace missing or not a trace | error entry, gate fails |
| codegen non-zero | error entry, gate fails |
| duplicate task id | error entry (first trace kept), gate fails |
| nothing matched | error "no task files matched", gate fails |
| invalid `fail-on` | summarize exits 2 with no `failed` output; the gate sees an empty value and fails |
| setup step fails (pnpm, install, Chromium) | the job fails at that step; no verdict is claimed |

## Testing strategy

- `node --test scripts/action/`: unit tests for each function, a CLI test that writes
  `GITHUB_OUTPUT`/`GITHUB_STEP_SUMMARY` into a temp directory, and two seeded property-style tests
  (fail decision equals "any kind in fail-on"; an error always fails). `Math.random` is not used, so
  a failing seed reproduces.
- The test file is `summarize-test.mjs`, matched by Node's runner but not by vitest's include
  patterns, so `pnpm test:scripts` does not try to run it.
- Local end-to-end: the shell script and summarize run against real traces from a locally served
  fixtures build.
- CI end-to-end: the dogfood workflow.

## Decisions and limits

- Linux runners only (`--with-deps` uses apt).
- No dependency cache: caching the pnpm store would need the caller to pass a lockfile path outside
  their workspace; a cold install of two packages is cheap enough.
- `README.md` is another lane's file; `docs/ACTION.md` carries the documentation and the README link
  is requested separately.
- The `fail-on` gate can only see findings in traces; it does not re-derive the CLI exit code.
