# Implementation Plan

- [x] 1. Checker core (G-61)
  - [x] 1.1 `CP437_HIGH`, `cp437Byte`, `garble` in `scripts/check-encoding.mjs` _(G-61)_
    _Requirements: 1.4, 3.2_
  - [x] 1.2 `findMojibake` with the fatal UTF-8 decode, and `repairText` _(G-61)_
    _Requirements: 1.1, 1.2, 1.3, 3.1_
  - [x] 1.3 `lineColumn` and the report line format _(G-61)_
    _Requirements: 2.1, 2.2_

- [x] 2. CLI (G-61)
  - [x] 2.1 `main(argv)`: git file list or explicit paths, binary skip, invalid UTF-8 failure _(G-61)_
    _Requirements: 4.1, 4.2, 4.3, 4.4_
  - [x] 2.2 `--fix`, exit codes 0/1/2 and the crash wrapper _(G-61)_
    _Requirements: 3.1, 3.3, 5.1, 5.2, 5.3_

- [x] 3. Tests (G-61)
  - [x] 3.1 Properties 1-6 at `NUM_RUNS` in `scripts/__tests__/check-encoding.test.mjs` _(G-61)_
    _Requirements: 7.3_
  - [x] 3.2 Examples: U+251C U+00F9, U+0393 U+00C7 U+00F6, a 4-byte emoji, a clean line, and `main` on a temp git repo _(G-61)_
    _Requirements: 1.1, 2.1, 3.3, 4.1, 4.3, 4.4, 5.1, 5.2_
  - [x] 3.3 Mutation check: each property fails against at least one deliberate mutant; record them
    here _(G-61)_
    _Requirements: 7.4_

    Mutation check (2026-12-02, `pnpm exec vitest run --dir scripts scripts/__tests__/check-encoding.test.mjs` with each mutant applied to `scripts/check-encoding.mjs`, then restored):

    | Mutant | Properties that fail |
    |---|---|
    | M1 two-byte leads ignored (the first G-60 scan) | 1, 2, 4 (and 3 examples) |
    | M2 non-fatal UTF-8 decode | 5 |
    | M3 repair drops the character after a sequence | 2, 4 (and 3 examples) |
    | M4 column off by one | 6 (and the CLI report example) |
    | M5 any Latin-1 letter treated as a cp437 lead | 3 |
    | M6 two cp437 table entries swapped | 4 (and the Python table example) |

    M5 first survived: Property 3's generator filtered with `cp437Byte`, the function under test, so the
    mutant changed the generator too. The filter now reads `CP437_HIGH` directly, and M5 fails.

- [x] 4. Wiring (G-61)
  - [x] 4.1 `.kiro/hooks/encoding-guard.json` (`Stop` + `PostFileSave`), passing `check-hooks.mjs` _(G-61)_
    _Requirements: 6.2, 6.3, 6.4_
  - [x] 4.2 Separate droppable commit: root `check:encoding` script and `verify:p0` _(G-61)_
    _Requirements: 6.1_

- [x] 5. Evidence (G-61)
  - [x] 5.1 Run on `git show 357b172~1:docs/kiro-evidence/g54-a11y-reviews.md` (expect 26: 10 U+2014,
    15 U+203A, 1 U+00D7) and on dev (expect 0); paste both outputs in the PR _(G-61)_
    _Requirements: 7.1, 7.2_

- [x] 6. hades-codex CHANGES d301c00 on #141 (G-61)
  - [x] 6.1 Candidate decoder keeps U+FEFF (`ignoreBOM: true`); U+FEFF added to the generator's weighted
    constants; deterministic example `repairText(garble('x\uFEFFy'))` _(G-61)_
    _Requirements: 1.5, 3.2_
  - [x] 6.2 Symbolic links are skipped before any read or write, for git-listed and explicit paths;
    regression test with a tracked symlink to a file outside the repo, run with `--fix`, `--fix <path>`
    and no arguments, checks the target is unchanged _(G-61)_
    _Requirements: 4.5, 4.6_
  - [x] 6.3 Caution line after a check run with hits, header note, and an example pinning the
    box-drawing false positive _(G-61)_
    _Requirements: 3.4_
  - [x] 6.4 SonarCloud on #141: `findMojibake` and `main` split into `sequenceAt`, `regularFiles` and
    `readText` (cognitive complexity), `String.fromCodePoint`, and `// NOSONAR S4036` on the `git`
    call with the reason in a comment (PATH lookup, same as `check-provenance.mjs`) _(G-61)_

    Mutation check for 6.1-6.3 (2026-12-02, same command as 3.3):

    | Mutant | Tests that fail |
    |---|---|
    | M7 candidate decoder without `ignoreBOM` | Properties 1, 2, 4 and the U+FEFF example |
    | M8 caution line not printed | the CLI report example |
    | M9 symlink treated as a regular file | the symlink regression, **on Linux only**: on this Windows machine `symlinkSync` fails with EPERM (no Developer Mode), the test skips, and M9 survives locally. CI (ubuntu-latest) runs it unmutated. |

- [x] 7. hades-codex CHANGES bfe6da5 on #141 (G-61)
  - [x] 7.1 Walk every directory on the way to a path with `lstatSync` and skip the path if one is a
    link; regression test with a tracked `docs/notes.md` whose `docs/` is replaced by a junction to
    a directory outside the repo, run with `--fix`, `--fix docs/notes.md` and no arguments, checks
    the outside file is unchanged _(G-61)_
    _Requirements: 4.6_

    Mutation check for 7.1 (2026-12-02, Windows 11): M10 `firstLink` looks only at the last component
    (the bfe6da5 behaviour) fails the directory-link regression. The test uses a junction, so it runs
    here and on ubuntu-latest.
