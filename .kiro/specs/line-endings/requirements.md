# Requirements: line endings (G-62, #48)

## Introduction

Git for Windows installs with `core.autocrlf=true` in the system config. The repository has no
`.gitattributes`, so a clone on such a machine checks out every text file with CRLF.
`scripts/check-contracts.mjs` hashes the bytes of `packages/core/src/types.ts`, so the hash no longer
matches `.orchestra/contracts.sha`, and `pnpm verify:p0` fails on a clean, unchanged checkout
(reproduced on dev 02093cf: `6c7837f6...` against the frozen `3348fc16...`). AT9 needs a fresh clone to
pass `pnpm verify`, and a judge may clone on Windows. The same CRLF also breaks the comparison of the
`docs/KIRO_BRIEF.md` contract fence, which matches `\n` only.

The fix is a repository `.gitattributes` that makes the line endings in the working tree LF whatever
the clone's `core.autocrlf` is. Scripts are not changed.

## Glossary

- **Attributes file**: `.gitattributes` at the repository root.
- **Text file**: a tracked file that git does not treat as binary.
- **Binary file**: a tracked image (`.png`, `.gif`, `.jpg`, `.jpeg`, `.ico`, `.webp`) or font
  (`.woff`, `.woff2`).
- **CRLF clone**: `git clone -c core.autocrlf=true` of the repository.

## Requirement 1: LF in every checkout

**User Story:** As a judge on Windows, I want a fresh clone to pass `pnpm verify`, so that I can check
the entry without changing my git settings.

#### Acceptance Criteria

1. THE Attributes file SHALL set `text=auto eol=lf` for every path.
2. WHEN a CRLF clone checks out a text file, THE working copy SHALL contain no CR byte that is not
   in the index.
3. WHEN a CRLF clone runs `node scripts/check-contracts.mjs`, THE command SHALL exit 0 and print
   `contracts OK` and `docs/KIRO_BRIEF.md contract block OK`.
4. THE Attributes file SHALL mark every Binary file `binary`, whatever the letter case of its
   extension, so that no conversion can change its bytes.

## Requirement 2: The index is already normalised

**User Story:** As a maintainer, I want adding the attributes to change no content, so that the PR is
safe to merge just before the freeze.

#### Acceptance Criteria

1. THE index SHALL hold no text file with CR LF or mixed line endings (`git ls-files --eol` shows only
   `i/lf`, `i/none` or `i/-text`).
2. WHEN the attributes are added, THE only content change SHALL be the renormalisation that
   `git add --renormalize .` makes. On dev 9266c6a that is one CR byte at line 62 of
   `.kiro/specs/github-action/tasks.md`.
3. THE hash in `.orchestra/contracts.sha` SHALL NOT change, because `types.ts` is already LF in the
   index.

## Requirement 3: Guarded by tests

**User Story:** As CI, I want a test that fails if the attributes are removed or weakened, so that
the Windows clone cannot quietly break again.

#### Acceptance Criteria

1. THE test suite SHALL run under `pnpm test:scripts`, which `verify:p0` and CI already run.
2. THE test suite SHALL build a temporary repository from the working-tree Attributes file and the
   contract files, make a CRLF clone of it, and run `check-contracts.mjs` in the clone (Requirement 1.3).
3. THE test suite SHALL check, with fast-check at `NUM_RUNS`, that `git check-attr` resolves
   `eol=lf` for generated text paths and `binary` for generated Binary file paths in any letter case.
4. THE test suite SHALL check every tracked path against Requirement 2.1.
