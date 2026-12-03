# Requirements Document

## Introduction

On 2026-12-02 this repository had cp437 mojibake committed three times. Each time, text passed
through a Windows console set to code page 437, and the UTF-8 bytes of every non-ASCII character
were stored as one cp437 character per byte. The cases were `docs/kiro-evidence/g54-a11y-reviews.md`
(26 characters, #138/#139), the keyboard-explorer spec on `kiro/spec-sync` (34 characters, then 2
more, #124). A reviewer found each one. The first scan looked only for three-byte sequences starting
with `Γ` (U+0393), and hades-codex had to find the two-byte U+251C U+00F9 (a garbled `×`) by hand. Nothing in
`pnpm verify` or in the Kiro hooks checks for this.

This spec adds `scripts/check-encoding.mjs`, a checker that finds every such sequence, reports where
it is and what it should be, and can repair it. Issue #140, GOAL item G-61.

Scope: `scripts/check-encoding.mjs`, `scripts/__tests__/check-encoding.test.mjs`, this spec, and a
Kiro hook. The root `package.json` script and the `verify:p0` wiring belong to `hades-claude-orch`, so
they go in a separate commit that can be dropped. Out of scope: any other encoding (Latin-1,
Windows-1252), line endings (#48), and files git does not track.

## Glossary

- **cp437 character**: one of the 128 characters that code page 437 maps bytes `0x80`-`0xFF` to.
- **lead character**: a cp437 character whose byte is `0xC2`-`0xF4`, a valid UTF-8 lead byte.
- **continuation character**: a cp437 character whose byte is `0x80`-`0xBF`.
- **mojibake sequence**: a lead character followed by the number of continuation characters its lead
  byte requires (1 for `0xC2`-`0xDF`, 2 for `0xE0`-`0xEF`, 3 for `0xF0`-`0xF4`), whose bytes are
  valid UTF-8. Its **repair** is that UTF-8 decoding.
- **garble(s)**: what the Windows console stores for a string `s`: each byte of the UTF-8 encoding of
  `s` below `0x80` as itself, and each byte at or above `0x80` as its cp437 character.
- **Checker**: `scripts/check-encoding.mjs`.

## Requirements

### Requirement 1: Find every mojibake sequence

**User Story:** As a reviewer, I want every garbled character found by a script, so that I do not
have to spot a garbled `×` by eye.

#### Acceptance Criteria

1. WHEN the Checker scans a text, THE Checker SHALL report every mojibake sequence in it, scanning
   left to right with no overlap, for all three sequence lengths (two, three and four bytes).
2. WHEN a lead character is followed by continuation characters whose bytes are not valid UTF-8 (for
   example an overlong `0xE0 0x80 0x80`, or a surrogate `0xED 0xA0 0x80`), THE Checker SHALL NOT
   report them.
3. WHEN a text contains no lead character, THE Checker SHALL report nothing.
4. FOR every string `s`, THE Checker SHALL find in `garble(s)` exactly one sequence per non-ASCII code
   point of `s`, in order, and each sequence's repair SHALL be that code point.
5. WHEN a sequence's bytes are EF BB BF, THE Checker SHALL repair it to U+FEFF, wherever it is in the
   text. A U+FEFF inside a text is a character, not a byte order mark (hades-codex on #141).

### Requirement 2: Say where and what

**User Story:** As the agent that wrote the file, I want the exact place and the intended character,
so that I can fix it in one step.

#### Acceptance Criteria

1. WHEN the Checker reports a sequence, THE Checker SHALL print one line
   `<path>:<line>:<column>: <code points of the sequence> -> <code point of the repair> (<repair>)`, with
   1-based line and column counted in UTF-16 code units.
2. WHEN the Checker finishes, THE Checker SHALL print `encoding: <n> mojibake sequence(s) in <f>
   file(s), <k> file(s) scanned`.

### Requirement 3: Repair on request

**User Story:** As the agent that wrote the file, I want a repair that is the exact inverse, so that
no other character changes.

#### Acceptance Criteria

1. WHEN the Checker runs with `--fix`, THE Checker SHALL replace each reported sequence with its
   repair, SHALL leave every other character unchanged, and SHALL write the file back as UTF-8
   without a byte order mark.
2. FOR every string `s`, repairing `garble(s)` SHALL give back `s`.
3. WHEN `--fix` has repaired every reported sequence, THE Checker SHALL exit `0` and print how many
   it repaired.
4. WHEN the Checker reports sequences without `--fix`, THE Checker SHALL print a caution that the
   detection is heuristic: real text made of cp437 characters (for example the box-drawing pair
   U+251C U+2502) matches the same pattern, and `--fix` would rewrite it (U+251C U+2502 becomes U+00F3).
   The caution SHALL tell the user to inspect each reported line before running `--fix`.

### Requirement 4: Which files

**User Story:** As a maintainer, I want the check to cover the files git tracks, so that it matches
what a fresh clone gets.

#### Acceptance Criteria

1. WHEN the Checker runs with no path arguments, THE Checker SHALL scan every file that
   `git ls-files --cached --others --exclude-standard` lists and that exists on disk.
2. WHEN the Checker runs with path arguments, THE Checker SHALL scan exactly those files.
3. IF a file contains a NUL byte, THEN THE Checker SHALL skip it as binary.
4. IF a file is not valid UTF-8, THEN THE Checker SHALL report `<path>: not valid UTF-8` and count it
   as a failure.
5. IF a path (listed by git or given as an argument) is a symbolic link, THEN THE Checker SHALL
   neither read nor write it, and SHALL print `<path>: symbolic link, skipped`. Git lists a tracked
   symlink as a path, and following it let `--fix` rewrite a file outside the repository (hades-codex
   on #141).
6. IF a directory on the way to a path is a symbolic link (on Windows, also a junction), THEN THE
   Checker SHALL neither read nor write the path, and SHALL print
   `<path>: inside symbolic link <link>, skipped`. Checking only the last component let `--fix`
   rewrite a file outside the repository through a symlinked parent directory (hades-codex
   CHANGES bfe6da5 on #141). The directories checked are those below the working directory when
   the path is inside it, and every directory from the filesystem root otherwise.
7. IF a path is not a regular file (for example a directory), THEN THE Checker SHALL skip it.

### Requirement 5: Exit codes

**User Story:** As CI, I want an exit code I can gate on, so that mojibake cannot merge.

#### Acceptance Criteria

1. WHEN no sequence and no invalid file is found, THE Checker SHALL exit `0`.
2. WHEN any sequence (without `--fix`) or any invalid UTF-8 file is found, THE Checker SHALL exit `1`.
3. IF the Checker itself fails (for example git is missing), THEN THE Checker SHALL print
   `encoding: crashed - <message>` and exit `2`.

### Requirement 6: Run it where the damage happens

**User Story:** As Mudit, I want Kiro to catch its own mojibake before it pushes, so that a reviewer
does not have to.

#### Acceptance Criteria

1. THE repository SHALL have a root script `check:encoding` that runs the Checker, and `verify:p0`
   SHALL run it (droppable commit, `hades-claude-orch` owns `package.json`).
2. WHEN a Kiro agent turn ends, THE Kiro hook `.kiro/hooks/encoding-guard.json` SHALL run
   `pnpm -s check:encoding` (trigger `Stop`), because the damage so far came from shell writes, not
   editor saves.
3. WHEN a file under `docs/` or `.kiro/` is saved in the IDE, THE same hook file SHALL run the check
   (trigger `PostFileSave`, matcher `(^|[\\/])(docs|\.kiro)[\\/]`).
4. THE hook file SHALL pass `node scripts/check-hooks.mjs`.

### Requirement 7: Evidence

**User Story:** As a judge, I want proof that the checker catches the real incidents, so that the
claim is not only from generated tests.

#### Acceptance Criteria

1. WHEN the Checker scans the pre-fix revision of `docs/kiro-evidence/g54-a11y-reviews.md`
   (`git show 357b172~1:docs/kiro-evidence/g54-a11y-reviews.md`, before G-60's repair), THE Checker
   SHALL report 26 sequences: 10 `U+2014`, 15 `U+203A` and 1 `U+00D7`.
2. WHEN the Checker scans `dev` after this change, THE Checker SHALL report 0 sequences.
3. Each property in `scripts/__tests__/check-encoding.test.mjs` SHALL run at least `NUM_RUNS` (200)
   fast-check cases, using the shared constant from `packages/core/src/test-arbitraries.ts`.
4. Each property SHALL fail against at least one deliberate mutant of the Checker, recorded in
   `tasks.md`.
