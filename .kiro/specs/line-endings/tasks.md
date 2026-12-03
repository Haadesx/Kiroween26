# Tasks: line endings (G-62, #48)

- [x] 1. Test first (G-62)
  - [x] 1.1 `scripts/__tests__/line-endings.test.mjs` with Properties 1-4 (fast-check, `NUM_RUNS`).
    Run it on dev before the fix and record which properties fail _(G-62)_
    _Requirements: 3.1-3.4_

    On dev 9266c6a (no `.gitattributes`), all four fail: Property 1 (`types.ts` has CR in the clone),
    Property 2 (199 of 199 text paths without `eol=lf`), Property 3 (200 of 200 binary paths not
    binary), and Property 4 (one `i/mixed` file).

- [x] 2. Attributes (G-62)
  - [x] 2.1 `.gitattributes`: `* text=auto eol=lf` and case-insensitive `binary` lines for images and
    fonts _(G-62)_
    _Requirements: 1.1, 1.4_
  - [x] 2.2 `git add --renormalize .`; check that the only change is the CR at line 62 of
    `.kiro/specs/github-action/tasks.md` and that `contracts.sha` is unchanged _(G-62)_
    _Requirements: 2.2, 2.3_

    `git diff --cached --ignore-cr-at-eol` was empty; `contracts.sha` is still `3348fc16...`.

- [x] 3. Verify (G-62)
  - [x] 3.1 Mutation check: no attributes file; `eol=lf` removed; the binary lines in lower case only.
    Each must fail a property _(G-62)_

    | Mutant | Result |
    |---|---|
    | M1 `* text=auto` without `eol=lf` | 2 failed (Properties 1, 2) |
    | M2 `*.png binary` instead of the bracket class | 1 failed (Property 3) |
    | M3 no `.gitattributes` | 3 failed (Properties 1, 2, 3; Property 4 passes because the renormalised index was staged) |

  - [x] 3.2 After pushing, make a real CRLF clone of the branch from GitHub on Windows and run
    `pnpm install`, `node scripts/check-contracts.mjs` and `pnpm verify:p0`; paste the output in the PR _(G-62)_
    _Requirements: 1.2, 1.3_

    2026-12-02, Windows 11, Git 2.40.0, `git -c core.autocrlf=true clone --depth 1 --branch
    kiro/line-endings` at 86874f8: 0 working files with CRLF, `contracts OK (3348fc169138)`, and
    `pnpm verify:p0` exit 0. `check:provenance` printed SKIP, because the clone is shallow.
