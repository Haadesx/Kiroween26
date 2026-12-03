# Implementation Plan

Work items are `(G-48)`. `[x]` means done and verified in this working tree; nothing is committed
or pushed yet.

- [x] 1. Spec
  - [x] 1.1 Write `requirements.md`, `design.md`, `tasks.md` in `.kiro/specs/github-action/` _(G-48)_
    _Requirements: all_

- [x] 2. Summary script
  - [x] 2.1 `scripts/action/summarize.mjs`: `parseFailOn`, `shouldFail`, `parseResults`, `collect`, `evaluate`, `renderMarkdown`, `cell`, CLI with `id` subcommand, `GITHUB_OUTPUT` and `GITHUB_STEP_SUMMARY` writers _(G-48)_
    _Requirements: 3.1, 3.4, 3.5, 4.1-4.6, 6.1, 6.4_
  - [x] 2.2 `scripts/action/summarize-test.mjs` with `node:test` only, including the seeded property tests for the fail decision and for "an error always fails" _(G-48)_
    _Requirements: 6.1, 6.2, 6.3_

- [x] 3. Exploration script
  - [x] 3.1 `scripts/action/explore-all.sh`: glob expansion, per-task explore + codegen, exit codes recorded in `results.tsv`, duplicate-id and exit-2 handling _(G-48)_
    _Requirements: 1.2, 2.2-2.6_

- [x] 4. Action
  - [x] 4.1 `action.yml`: inputs, outputs, setup, install/build from `github.action_path`, Chromium, explore, summarize, upload, gate _(G-48)_
    _Requirements: 1.1, 1.3, 1.4, 2.1, 3.1, 3.6, 3.7, 5.1, 5.2_
  - [x] 4.2 `action.yml`: read `packageManager` from `${{ github.action_path }}/package.json` in a step before `pnpm/action-setup` and pass it as `version`; drop `package_json_file`, which does not resolve in a composite action _(G-48)_
    _Requirements: 1.1, 5.1_

- [x] 5. Dogfood workflow
  - [x] 5.1 `.github/workflows/action-dogfood.yml`: `unit`, `expect-fail` (continue-on-error + assert outcome and `traps >= 1`), `expect-pass` _(G-48)_
    _Requirements: 7.1-7.4_

- [x] 6. Docs
  - [x] 6.1 `docs/ACTION.md` "Use TabQuest in your CI" _(G-48)_
    _Requirements: 8.1, 8.2_

- [x] 7. Validation
  - [x] 7.1 `node --test scripts/action/` passes; `eslint scripts/action` clean _(G-48)_
  - [x] 7.2 `action.yml` and the workflow parse as YAML; the filtered install, build and `playwright --version` work from a clean clone _(G-48)_
  - [x] 7.3 `explore-all.sh` and `summarize.mjs` run against real traces from `node packages/cli/dist/bin.js explore` on a locally served fixtures build: cursed = trap + blocked (exit 1), fixed and Haunted Settings = no trap/blocked; the crash (exit 2) and no-match paths fail _(G-48)_
    _Requirements: 2.2-2.4, 3.1, 3.2_

- [x] 9. Review fixes (hades-codex, PR #95)
  - [x] 9.1 Spec updated first: requirements 2.1, 3.1, 3.8, 4.2, 6.2, 7.5, 7.6; design pnpm section _(G-48)_
  - [x] 9.2 Blocker 1: `collect` sets `truncated`, `evaluate` returns `inconclusive` and fails on it, `renderMarkdown` shows `inconclusive`; regression test (exit 0 + `completed` + `truncated: true` => failed) and the seeded property loop extended to "kind in fail-on OR truncated OR error" _(G-48)_
    _Requirements: 3.1, 3.8, 4.2, 6.2_
  - [x] 9.3 Blocker 2: drop `pnpm/action-setup`; `npm install --global pnpm@<pinned>` after `setup-node`, version check _(G-48)_
    _Requirements: 1.3, 2.1_
  - [x] 9.4 Dogfood: `truncated-gate` and `consumer` jobs _(G-48)_
    _Requirements: 7.5, 7.6_

- [x] 8. Needs a real GitHub run (cannot be checked locally)
  - [x] 8.1 Run `action-dogfood.yml` via `workflow_dispatch` after the branch is pushed; confirm the npm-installed pnpm, the `consumer` job, the artifact uploads and the assertions behave on a runner _(G-48)_
    _Requirements: 7.1-7.3_
    Done (G-79, issue #180): `workflow_dispatch` run 47083272270 on `dev` ae29b7e, all 6 jobs green. Each audit job logs `npm install --global "pnpm@10.27.0"`, the consumer job pins pnpm 9.15.0 in its own workspace, the cursed job's outcome is `failure` with `traps=1`, fixed checkout and Haunted Settings pass, and the run uploaded `tabquest-cursed`, `tabquest-consumer` and `tabquest-clean`.
  - [x] 8.2 Ask the README owner to link `docs/ACTION.md` _(G-48)_
    _Requirements: 8.2_
    Done: `README.md` on `dev` ae29b7e links [`docs/ACTION.md`](../../../docs/ACTION.md) in its GitHub Action section.

- [x] 10. Hardening (issue #99)
  - [x] 10.1 Spec updated first: requirements 3.9, 3.10, 6.2, 7.7; design error table _(G-48)_
  - [x] 10.2 `explore-all.sh`: a missing task path emits `::error file=<path>::` and records exit 2 instead of being skipped; `codegen` also runs after exit 3 _(G-48)_
    _Requirements: 3.9_
  - [x] 10.3 `summarize.mjs`: exit 3 maps to INCONCLUSIVE and fails the gate, independent of `stats.truncated`; tests for the missing-task row, exit 3 with an untruncated trace, and the seeded property loop including exit 3 _(G-48)_
    _Requirements: 3.10, 6.2_
  - [x] 10.4 Dogfood job `missing-task` runs the real script with one real task path and one missing path and asserts the gate fails with the path named _(G-48)_
    _Requirements: 7.7_

- [x] 11. Pinned dependencies (G-84, issue #192)
  - [x] 11.1 Spec first: Requirement 9, design "Pinned dependencies" with Properties 9.1-9.3 and mutation plan A1-A6; glossary lists explore exit 3 _(G-84)_
  - [x] 11.2 `scripts/__tests__/action-pins.test.mjs`: Properties 9.1-9.3, seeded (`RUNS`); see 9.3 fail on dev _(G-84)_ (2 of 8 failed on dev, at `action.yml` lines 68, 79 and 125)
    _Requirements: 9.1-9.3_
  - [x] 11.3 `action.yml`: pin `setup-node` and `upload-artifact` to commit SHAs with release comments; `--ignore-scripts` _(G-84)_
    _Requirements: 9.1, 9.3, 9.4_
  - [x] 11.4 Mutation check A1-A6 _(G-84)_: 6 of 6 killed (A1-A5 failed 1 test each, A6 failed 2)
  - [x] 11.5 `action-dogfood` green on the branch via `workflow_dispatch` _(G-84)_: run 47138795278, 6 of 6 jobs green; the job log downloads `actions/setup-node@49933ea...` and `actions/upload-artifact@ea165f8...` and runs `npm install --global --ignore-scripts`
    _Requirements: 9.4, 7.1_
