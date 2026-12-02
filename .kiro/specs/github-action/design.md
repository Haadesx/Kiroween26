# Design Document

## Overview

A composite action that glues existing pieces together and keeps the one piece of real logic
(pass/fail and the report) in a small tested Node script.

```
caller workflow
  uses: Haadesx/Kiroween26@ref
    1 read packageManager from action_path/package.json
    2 actions/setup-node 22, then `npm install --global pnpm@<that version>` (no pnpm/action-setup)
    3 pnpm install --frozen-lockfile --filter "@tabquest/cli..." ; pnpm --filter "@tabquest/cli..." build
    4 pnpm exec playwright install --with-deps chromium        (cwd packages/cli)
    5 explore-all.sh    -> <out>/<id>.trace.json, <out>/tests/<id>.spec.ts, <out>/results.tsv
    6 summarize.mjs     -> <out>/summary.md, $GITHUB_STEP_SUMMARY, $GITHUB_OUTPUT (traps, blocked, summary-path, failed)
    7 actions/upload-artifact@v4  (if: always())
    8 gate: fail if failed=true or no verdict (if: always())
```

### pnpm setup (why not `pnpm/action-setup`)

`pnpm/action-setup@v4` reads `package.json` from `GITHUB_WORKSPACE`, the CONSUMER's checkout, even
when `version` is passed (`src/install-pnpm/run.ts`): if that file pins another pnpm it fails
before the audit. Options considered:

| Option | Verdict |
| --- | --- |
| `package_json_file` pointing at the action manifest | needs a path relative to `GITHUB_WORKSPACE`; `github.action_path` is outside it on a runner (`/home/runner/work/_actions/...`), so the relative path is `../../_actions/...` and breaks on a different runner layout. Still couples us to action-setup internals. |
| `corepack` scoped to `github.action_path` | corepack reads the nearest `packageManager`, and is experimental and not bundled in every Node line. |
| `npm install --global pnpm@<version>` after `setup-node` | chosen: npm is always present with Node, the version comes only from the action's own `package.json`, and nothing reads the consumer's manifest. |

The pnpm commands also run with `working-directory: ${{ github.action_path }}`, so pnpm's own
`packageManager` check sees TabQuest's manifest. A step verifies `pnpm --version` equals the pinned
version. `actions/setup-node@v4` is used without a `cache` input, so it does not read the consumer's
manifest either.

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
| `collect(rows, loadTrace)` | per task: `{error}` for explore exit other than 0/1/3 or an unreadable trace (exit 3 with no trace is still INCONCLUSIVE, not an error), else `{id, title, findings, stats, truncated, codegenError}`; `truncated = stats.truncated === true`, `inconclusive = truncated || exploreExit === 3` |
| `evaluate(entries, failOn)` | `{traps, blocked, errors, inconclusive, failingKinds, failed}`; `inconclusive` lists one message per truncated or exit-3 task; `failed = errors.length > 0 || inconclusive.length > 0 || shouldFail(all, failOn)`; zero entries is an error |
| `renderMarkdown(entries, failOn, verdict)` | the job summary |
| `cell(value)` | escape one table cell |

`FINDING_KINDS` duplicates the union in `types.ts` on purpose (the frozen contract is not imported
from a script that runs before anything is built). If the union ever changes, `parseFailOn` rejects
the new kind loudly rather than ignoring it.

CLI: `--results`, `--out`, `--fail-on`, `--no-exit-code`; subcommand `id <task.json>`. Exit 0 pass,
1 fail (unless `--no-exit-code`), 2 bad usage. The id must match `[A-Za-z0-9._-]+` because it becomes
a file name.

### Dogfood workflow

Six jobs: `unit` (`node --test scripts/action/*-test.mjs`), `missing-task` (real script, one real and one missing task path, stub CLI, asserts annotation, row and failed gate), `truncated-gate` (runs `summarize.mjs`
on a truncated trace and asserts exit 1), `expect-fail`, `expect-pass`, and `consumer` (a temporary
workspace whose root `package.json` pins `pnpm@9.15.0` and holds a copy of the fixed task, with the
action checked out into `tabquest-action/` and used as `uses: ./tabquest-action`, because a `uses:`
step cannot take a `working-directory`; asserts a pass). All but the first
two use `uses: ./` against the deployed fixtures. `expect-fail` runs the action with `continue-on-error: true`
and asserts `steps.audit.outcome == 'failure'` and `traps >= 1`. Artifact names differ per job
because upload-artifact v4 rejects duplicate names within a run.

## Data models

`results.tsv` (tab separated, one line per matched task) and the existing `Trace`. No new
persistent format and no change to `types.ts` or the JSON schema.

## Error handling

| Situation | Behaviour |
| --- | --- |
| trace has `stats.truncated: true` | INCONCLUSIVE message naming the task, gate fails, evidence still uploaded. A partial exploration cannot show that no trap exists, even with explore exit 0 |
| explore exit 3 | INCONCLUSIVE message naming the task, gate fails, trace loaded if present, codegen still runs; independent of `stats.truncated` |
| explore exit 2 or any other non-0/1/3 | error entry, annotation, other tasks still run, gate fails |
| matched task path is not a file | `::error file=<path>::` annotation, row `<path> TAB TAB 2 TAB`, gate fails, other tasks still run |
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
