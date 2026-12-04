# Requirements Document

## Introduction

G-48 adds a reusable composite GitHub Action (`action.yml` at the repository root) so another repo
can run TabQuest's keyboard audit on its own task files against its own preview URL, and fail the job
on a keyboard trap or a blocked task. It wraps the existing CLI (`tabquest explore`, `tabquest
codegen`); it does not change `packages/**` or `types.ts`. The pass/fail aggregation lives in a
dependency-free Node script, `scripts/action/summarize.mjs`, so it can be unit-tested without a
browser. The action is dogfooded against the deployed fixtures.

The product guardrails apply unchanged (`.kiro/steering/product.md`): the audit is bounded and is not
WCAG certification, a finding is evidence, and no exploration is ever faked.

## Glossary

- **action** - the composite action defined by `action.yml`.
- **task file** - a `TaskSpec` JSON file in the caller's repository (`*.task.json`).
- **trace** - the `tabquest.trace/v1` JSON the CLI writes for one task.
- **fail-on** - the set of `FindingKind` values that fail the step.
- **summary script** - `scripts/action/summarize.mjs`.
- **explore exit code** - the CLI's code: 0 no trap/blocked, 1 trap or blocked, 2 usage error or crash,
  3 inconclusive (truncated exploration, #109; Requirement 3.10).

### Requirement 1 - Use from another repository

**User Story:** As a maintainer of another repo, I want to add one `uses:` step with a glob of task
files and a URL, so that keyboard journeys are audited in my pipeline.

#### Acceptance Criteria

1. The action SHALL be addressable as `Haadesx/Kiroween26@<ref>` and SHALL declare the inputs `tasks`
   (required), `base-url` (required) and `fail-on` (default `trap,blocked`).
2. WHEN `tasks` holds one or more whitespace-separated globs, THEN the action SHALL expand them
   against the caller's workspace, including `**`, de-duplicate and sort the matches.
3. The action SHALL read TabQuest's code from `github.action_path`, and SHALL NOT read the caller's
   `package.json` or lockfile to decide what to install.
4. The action SHALL declare the outputs `traps`, `blocked` and `summary-path`.

### Requirement 2 - Real, reproducible exploration

**User Story:** As a reviewer, I want every result to come from the real CLI, so that I can trust it.

#### Acceptance Criteria

1. The action SHALL set up Node 22 and pnpm (version taken from TabQuest's own `package.json`),
   run `pnpm install --frozen-lockfile`, build the CLI, and run `playwright install --with-deps
   chromium`. No setup step SHALL read the caller's `package.json`, so a caller that pins a different
   pnpm version (or none) does not affect, and is not broken by, the action.
2. FOR EACH matched task file the action SHALL run `tabquest explore <task> --base <base-url> --out
   <output-dir>/<id>.trace.json`, where `<id>` is the task's `id`.
3. WHEN `explore` exits 0 or 1 and wrote a trace, THEN the action SHALL run `tabquest codegen` on
   that trace into `<output-dir>/tests`.
4. WHEN `explore` exits 2, THEN the action SHALL record the task as an error, SHALL continue with
   the remaining tasks, and SHALL emit an error annotation naming the task file.
5. IF two matched task files share an `id`, THEN the action SHALL record an error instead of
   overwriting the first trace.
6. The action SHALL NOT synthesise, edit or substitute a trace.

### Requirement 3 - Gate

**User Story:** As a maintainer, I want the job to go red on the finding kinds I choose, so that a
trap cannot merge.

#### Acceptance Criteria

1. The action SHALL fail the step IF AND ONLY IF at least one finding in any trace has a kind listed
   in `fail-on`, OR at least one trace is truncated (Requirement 3.8), OR at least one error occurred
   (Requirement 2.4, 2.5, 3.2, 3.3).
2. WHEN no task file matches `tasks`, THEN the action SHALL fail with the message "no task files
   matched".
3. WHEN `codegen` exits non-zero or a trace cannot be read, THEN the action SHALL fail.
4. IF `fail-on` contains a value that is not a `FindingKind`, THEN the summary script SHALL exit 2
   naming the value, and the action SHALL fail rather than pass.
5. WHEN `fail-on` is empty, THEN only errors SHALL fail the step.
6. The action SHALL run the upload and the gate even when exploration found problems, so the
   artifact exists on a red run; the gate SHALL be the last step.
7. IF the summary step produced no verdict, THEN the gate SHALL fail instead of passing.
8. WHEN a trace has `stats.truncated` true (exploration stopped at a bound), THEN the task SHALL be
   reported as INCONCLUSIVE and the gate SHALL fail, whatever `fail-on` is and even when the
   explorer exited 0 and the findings are clean. The message SHALL name the task and say that a
   partial exploration cannot show the absence of a trap. The traces, generated tests and summary
   SHALL still be uploaded (3.6).
9. WHEN a matched task path is not a file (a typo or a missing file), THEN the action SHALL emit a
   `::error file=<path>::` annotation naming it and SHALL record a result row with explore exit 2,
   so the gate fails; the other tasks still run. A glob that matches nothing keeps the "no task
   files matched" behaviour (3.2).
10. WHEN `explore` exits 3 (inconclusive, a truncated run), THEN the action SHALL still run
    `codegen` on any trace written, SHALL label the task INCONCLUSIVE and SHALL fail the gate,
    whether or not `stats.truncated` is set. Exit 0 and 1 keep their meaning, 2 is an error and
    any other non-zero exit is an error.

### Requirement 4 - Job summary and outputs


**User Story:** As a developer reading a failed run, I want the findings and their explanations on
the run page, so that I do not have to open the log.

#### Acceptance Criteria

1. The action SHALL append markdown to `$GITHUB_STEP_SUMMARY` with one table row per task (result,
   traps, blocked, findings, states and presses from `stats`) and, per task, one row per finding with
   its kind, its dialog (or "page") and the trace's `explanation` text verbatim.
2. WHEN a trace's `stats.truncated` is true, THEN the summary SHALL say the exploration stopped at a
   bound and SHALL show the task's result as `inconclusive`.
3. The summary SHALL state that the run is a bounded keyboard audit and not WCAG certification, and
   SHALL NOT claim coverage of pages or states the run did not reach.
4. The summary script SHALL escape `|`, backslash, `<` and line breaks in every value it puts in a
   table cell.
5. The summary script SHALL write `traps`, `blocked` (counts of those kinds across all traces) and
   `summary-path` to `$GITHUB_OUTPUT`.
6. All numbers in the summary SHALL be read from the traces.

### Requirement 5 - Artifact

**User Story:** As a developer, I want the traces and generated tests, so that I can replay and fix
the finding locally.

#### Acceptance Criteria

1. The action SHALL upload `<output-dir>` (traces, `tests/*.spec.ts`, `results.tsv`, `summary.md`) as
   one artifact with `actions/upload-artifact` v4 (pinned to a commit, Requirement 9), named by the
   `artifact-name` input.
2. WHILE the job is failing, the action SHALL still upload (`if: always()`).

### Requirement 6 - The summary script

**User Story:** As a maintainer of the action, I want the decision logic testable in isolation.

#### Acceptance Criteria

1. The summary script SHALL use only Node built-ins and SHALL be testable with `node --test
   scripts/action/` using `node:test` only.
2. FOR ALL randomised findings lists, `fail-on` sets, truncation flags and explorer errors, the fail
   decision SHALL equal "any finding kind is in `fail-on` OR any trace is truncated OR any explore exit 3 OR any explorer
   error", and an error SHALL fail regardless of `fail-on` (property-style tests with a seeded
   generator). A regression test SHALL cover explore exit 0 + a `completed` finding + `truncated:
   true` => failed; explore exit 3 with an untruncated trace => inconclusive and failed; a missing
   task row (exit 2) => failed with the path named.
3. The test file SHALL NOT match vitest's default include patterns, so `pnpm test:scripts` is
   unaffected.
4. The summary script SHALL NOT import from `packages/**`.

### Requirement 7 - Dogfood

**User Story:** As the team, I want the action proven on our own fixtures in CI.

#### Acceptance Criteria

1. The workflow `.github/workflows/action-dogfood.yml` SHALL run on `workflow_dispatch` and on
   `pull_request` touching `action.yml`, `scripts/action/**` or the workflow, and SHALL use `./`
   against `https://haadesx.github.io/Kiroween26/fixtures/`.
2. The job on `tasks/cursed-checkout.task.json` SHALL use `continue-on-error` and SHALL then assert
   that the action's outcome was `failure` and `traps` is at least 1.
3. The job on `tasks/cursed-checkout-fixed.task.json` and `tasks/haunted-settings.task.json` SHALL
   pass with `traps` and `blocked` both 0.
4. The workflow SHALL run the script unit tests.
5. The workflow SHALL run the action as a consumer would: from a temporary consumer directory in the
   runner workspace whose own `package.json` pins a different pnpm version (`pnpm@9.15.0`) and
   holds a copy of `tasks/cursed-checkout-fixed.task.json`, and SHALL assert it passes. A `uses:`
   step cannot take a `working-directory`, so the consumer manifest sits at `GITHUB_WORKSPACE` (where
   `pnpm/action-setup` looked) and the action is checked out into a subdirectory (`uses:
   ./tabquest-action`).
6. The workflow SHALL feed a truncated trace (explore exit 0, a `completed` finding) to
   `summarize.mjs` and SHALL assert the gate fails, the message names the task, and the summary
   file exists.
7. The workflow SHALL run the action on one real task plus one missing task path and SHALL assert
   it fails and the missing path is named in the annotation.

### Requirement 8 - Documentation and ownership

#### Acceptance Criteria

1. `docs/ACTION.md` SHALL hold a "Use TabQuest in your CI" section with a copy-paste example,
   the inputs and outputs, and the bounded-audit wording.
2. This work SHALL NOT edit `README.md`, `packages/**` or `packages/core/src/types.ts`; the README
   link is requested from its owner.

### Requirement 9 - Pinned dependencies (G-84, issue #192)

**User Story:** As a maintainer who adds the TabQuest action to my CI, I want the code it runs to
be fixed by the TabQuest commit I pick, so that a moved tag or a package install script cannot
change what runs in my pipeline.

#### Acceptance Criteria

1. Every `uses:` step in `action.yml` SHALL reference an action as `owner/repo@<sha>`, where
   `<sha>` is a full 40-character lowercase hexadecimal commit SHA, followed on the same line by a
   comment `# v<major>.<minor>.<patch>` naming the release that commit is.
2. A `uses:` reference that is a tag, a branch or an abbreviated SHA SHALL fail the check in
   `scripts/__tests__/action-pins.test.mjs`; a local reference (`./...`) is out of scope, since
   `action.yml` has none.
3. Every `npm install` command in `action.yml` SHALL pass `--ignore-scripts`, so no package
   lifecycle script runs during the install. The pnpm version itself stays pinned by the action's
   own `package.json` (Requirement 1). The option SHALL count only where the shell passes it to
   npm: text after an unquoted `#` that starts a word is a shell comment and SHALL NOT satisfy
   this rule (Codex review of #193, 21168a7).
4. WHEN a pin is updated, THE new SHA SHALL be the commit its release tag points at (resolved with
   `gh api repos/<owner>/<repo>/commits/<tag> --jq .sha`), and the dogfood workflow SHALL pass on
   it (Requirement 7.1).
