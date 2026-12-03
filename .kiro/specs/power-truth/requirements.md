# Requirements Document

## Introduction

The Kiro Power `powers/tabquest-keyboard-audit/` ships four skills that tell an agent how to run and read the
TabQuest CLI. On 2026-12-03 a check of the Power against `dev` (3610a1f) found the `tabquest-cli` skill stale since
#109: its exit-code table lists only `0`, `1` and `2`, and it says the exit code "never looks at
`trace.stats.truncated`" and that "Exit 0 can therefore come from a truncated trace". The CLI exits `3` for a
truncated run with no trap or blocked finding (`exitCodeFor` in `packages/cli/src/traces.ts`; the help text in
`packages/cli/src/cli.ts`). README and `docs/ACTION.md` are correct. Nothing compares the Power's text with the CLI,
so it drifted without a failing check. Issue #184, GOAL item G-81.

Scope: this spec, `scripts/__tests__/power-truth.test.mjs`, and the text fix in
`powers/tabquest-keyboard-audit/skills/tabquest-cli/SKILL.md`. Out of scope: the CLI's behaviour (it is the source of
truth here), the Action's own gate table (its column "Effect on the gate" is the Action's, checked only for its codes),
and the Playwright MCP walk in `keyboard-trap-audit`, which does not run the CLI.

## Glossary

- **Skill**: a `SKILL.md` file under `powers/tabquest-keyboard-audit/skills/`.
- **CLI help**: the template strings in `packages/cli/src/cli.ts`, read as text.
- **CLI exit codes**: the codes listed on the `Exit codes:` line of `GLOBAL_HELP`, each with its meaning.
- **Command usage**: a `tabquest <command> ...` line under a `Usage:` heading in the CLI help. Its flags are the
  command's flags.
- **Exit-code table**: a Markdown table in a skill whose first header cell is `Code`.
- **CLI invocation**: a line inside a fenced code block that runs `node packages/cli/dist/bin.js <command>`,
  `pnpm tabquest <command>` or `tabquest <command>`.

## Requirements

### Requirement 1: Exit-code tables list the CLI's codes

**User Story:** As an agent that loaded the Power, I want the skill's exit-code table to match the CLI, so that I read
exit 3 as inconclusive instead of as an unknown failure.

#### Acceptance Criteria

1. WHEN a skill contains an exit-code table, THE test SHALL require the set of numeric codes in its first column to
   equal the set of CLI exit codes.
2. THE test SHALL require the row of each code to name what the CLI help says about it: code `1` mentions `trap` or
   `blocked`; code `2` mentions `usage` or `crash`; code `3` mentions `truncated` or `inconclusive`; code `0` mentions
   `no` and `trap`. The keywords are written in the test from this criterion, not read from the skill.
3. IF a skill has a heading containing "Exit codes" and no exit-code table, THEN THE test SHALL fail, so a deleted
   table cannot pass by having nothing to check.
4. THE test SHALL fail when it finds no exit-code table in the whole Power or fewer than four CLI exit codes, so a
   parser that matches nothing cannot pass.

### Requirement 2: No skill says truncation leaves the exit code unchanged

**User Story:** As an agent, I want no sentence telling me that a truncated run can exit 0, so that I do not argue
against the CLI's own contract.

#### Acceptance Criteria

1. WHEN a sentence of a skill mentions an exit code (`exit`, `exits` or `exit code`) and truncation (`truncated` or
   `stats.truncated`), THE test SHALL fail if that sentence also says the code is independent of truncation: it
   contains `never looks at`, `looks only at`, `ignores`, `ignored`, or says exit `0` can come from a truncated trace.
2. A sentence ends at `. `, `! `, `? ` followed by a capital letter or a backtick, or at a blank line or a heading.
   The check SHALL look only within one sentence, so "Exit 0 alone is not enough. Check `stats.truncated`." passes.

### Requirement 3: Documented flags and commands exist

**User Story:** As an agent, I want every command line in a skill to run, so that I do not get exit 2 from a flag the
CLI does not have.

#### Acceptance Criteria

1. WHEN a skill has a CLI invocation, THE test SHALL require its command to be one of the commands in the CLI help.
2. WHEN a skill has a CLI invocation, THE test SHALL require each of its `--flag` tokens to be one of that command's
   usage flags, `--base-url` (the documented alias of `--base`) or `--help`.
3. WHEN a skill names a flag in inline code outside fenced blocks (a code span that starts with `--`), THE test SHALL
   require it to be a flag of at least one CLI command. Flags of other tools inside fenced blocks (for example
   `pnpm install --frozen-lockfile`) are not checked.
4. THE test SHALL fail if it parses fewer than three commands from the CLI help.
5. WHEN the test reads a flag in an invocation (3.2) or a code span (3.3), THE test SHALL take the whole option name
   the way `packages/cli/src/args.ts` does: the token from `--` up to the first whitespace or `=`. A supported flag
   followed by other characters (`--base_url`, `--out2`) SHALL be read as that longer name, so it fails 3.2 or 3.3.

### Requirement 4: The tabquest-cli skill states the current contract

#### Acceptance Criteria

1. THE `tabquest-cli` skill SHALL list exit code `3` (truncated without a verdict, inconclusive) and SHALL say that a
   truncated run with a trap or blocked finding exits `1`.
2. THE skill SHALL say that plain `replay` also exits `3` when a fresh run was truncated without a verdict.
3. THE skill SHALL keep the rule that exit `0` is not a success signal: a fixed page needs a `completed` finding and
   `stats.truncated === false`.
