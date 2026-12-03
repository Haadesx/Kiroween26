# Design Document

## Overview

One Vitest file, `scripts/__tests__/power-truth.test.mjs`, reads `packages/cli/src/cli.ts` as text and every
`SKILL.md` of the Power, extracts claims with small pure helpers, and compares. No runtime code changes. The CLI is
the source of truth: the test never imports the built CLI, so it runs in `pnpm test:scripts` without a build.

## Helpers (exported from the test file, pure)

- `cliExitCodes(source)`: the first `Exit codes:` line of `GLOBAL_HELP`, split on the middle dot (`\u00b7`) or `;`
  into `{ code, meaning }` pairs (`/(\d+)\s+(.+)/`).
- `cliUsage(source)`: every line matching `^\s*tabquest (\w+) (.*)$` whose command is not `--help`, as a map from
  command to the set of `--flag` tokens on its usage lines.
- `exitTables(md)`: each Markdown table whose first header cell is `Code` (case-insensitive), as rows
  `{ code, cells, line }`. Rows whose first cell is not a number are skipped (the separator row).
- `exitHeadings(md)`: the 1-based lines of `#` headings containing "exit codes".
- `sentences(md)`: the text outside fenced blocks, split per Requirement 2.2, each with its starting line.
- `truncationDenials(md)`: the sentences of Requirement 2.1.
- `invocations(md)`: CLI invocations inside fenced blocks as `{ command, flags, line }`. A flag is a whitespace
  token after the command that starts with `--`, cut at its first `=` (Requirement 3.5, the same rule as
  `packages/cli/src/args.ts`).
- `proseFlags(md)`: code spans outside fenced blocks that start with `--`, with the flag name up to the first space,
  `=` or closing backtick (Requirement 3.5).

## Correctness properties

Properties 1-3 run with fast-check under the shared seeded `RUNS` from `packages/core/src/test-arbitraries.ts`
(200 runs, `FC_SEED` overrides).

### Property 1: exit-table parsing is exact (1.1, 1.4)
For any non-empty set of codes 0-9, each with a meaning drawn from words with no `|`, rendered as a Markdown table
with header `| Code | Meaning |` (optionally a third column) in any row order and surrounded by arbitrary prose
lines, `exitTables` returns one table whose codes equal the set and whose meaning cells equal the drawn meanings. With
the header cell renamed to anything else, it returns no table.

### Property 2: invocation parsing is exact (3.1, 3.2, 3.5)
For any command name and any set of flags drawn from `[a-z][a-z0-9_.-]*` (so names with `_`, digits and `.` occur),
rendered as
`node packages/cli/dist/bin.js <command> <path> --f1 <value> --f2 ...` (with or without `--f=value` form) inside a
fenced block, `invocations` returns that command and exactly that flag set. The same line outside a fence yields
nothing.

### Property 2b: a supported flag with a suffix is not that flag (3.2, 3.3, 3.5)
For any flag from the CLI's own usage lines and any non-empty suffix of characters other than whitespace, `=` and a
backtick, the flag with the suffix appended is returned whole by `invocations` (in a fence) and by `proseFlags` (in
a code span), and is not among the CLI's flags. Two examples are kept as plain tests: `--base_url <url>` in an
`explore` line (Codex CHANGES 0949a6a on #185: the old `--[a-z][a-z-]*` read it as `--base` and passed, while the
built CLI exits 2 with `unknown option --base_url`) and `` `--out2` `` in prose.

### Property 3: the denial check is sentence-scoped (2.1, 2.2)
For any prose words with no sentence ends, the sentence "<words> exit code <words> never looks at
`stats.truncated` <words>." is reported by `truncationDenials`. Inserting `. Then` between the denial phrase and the
truncation mention splits the sentence and the report is empty.

### Property 4: the real Power agrees with the real CLI (1.1-1.3, 2.1, 3.1-3.4)
Example-based over the files on disk: every exit-code table in every skill passes 1.1 and 1.2; every "Exit codes"
heading has a table after it and before the next heading; no skill has a truncation denial; every invocation and
prose flag passes 3.1-3.3; the CLI help yields four exit codes and at least three commands; the Power yields at least
one exit-code table and at least one invocation.

### Property 5: the tabquest-cli skill states the contract (4.1-4.3)
Its exit-code table has a row for `3`; its text contains a sentence saying a truncated run with a trap or blocked
finding exits 1; a sentence of the Replay section that does not mention `--diff-only` names `3` and truncation (the
`--diff-only` sentence already had a `3` on `dev`, so it cannot count); and the rule that exit `0` needs a `completed`
finding and `stats.truncated === false` is still there.

### Known limit of Property 4 (2.1)
The denial check needs the exit code and truncation in the same sentence. A pronoun breaks the link: on `dev`,
"It never looks at `trace.stats.truncated`" follows "The exit code looks only at finding kinds" and is not reported.
The table check (1.1) and Property 5 are what catch that drift; the denial check catches the sentence that names
exit 0 and truncation together ("Exit 0 can therefore come from a truncated trace").

## Mutation plan
Each must fail the suite, then be restored:
- M1 delete the `3` row from the `tabquest-cli` exit table.
- M2 add "The exit code never looks at `trace.stats.truncated`." to the Exit codes section.
- M3 change `--fail-on-diff` to `--fail-on-drift` in the Replay code block.
- M4 rename `codegen` to `generate` in the Codegen code block.
- M5 add `4 unknown` to `GLOBAL_HELP`'s `Exit codes:` line in `cli.ts` (restored from git after the run).
- M6 change the code `2` meaning in the `keyboard-trap-ci` table to "Something else".
- M7 delete the whole `tabquest-cli` exit table but keep its heading.
- M8 break `exitTables` so it matches no header (Property 4's at-least-one guard must fail).
- M9 put the old flag regex `--[a-z][a-z-]*` back in `invocations` (Properties 2 and 2b must fail).
- M10 put the old regex back in `proseFlags` (Property 2b must fail).
- M11 change `--base <url>` to `--base_url <url>` in the `tabquest-cli` Explore block (Property 4 must fail).

Result (2026-12-03, `node` script applying each mutant, `vitest run --dir scripts power-truth`, `git checkout` after
each): 8 of 8 killed. Failing tests per mutant: M1 2, M2 1, M3 1, M4 1, M5 3, M6 1, M7 2, M8 6 (of 28).

Result for M9-M11 (2026-12-03 11:15 ET, applied one at a time, `vitest run scripts/__tests__/power-truth.test.mjs`,
`git checkout` after each): 3 of 3 killed. M9 fails 3 tests (Property 2 and both Property 2b tests), M10 fails 2
(both Property 2b tests), M11 fails 1 (Property 4, `tabquest-cli` invocations). M11 passed all 28 tests before this
change, as the review showed. The built CLI rejects the M11 line: `tabquest: unknown option --base_url`, exit 2.
