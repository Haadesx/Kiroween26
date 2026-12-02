# Implementation Plan

- [ ] 1. Checker core (G-61)
  - [ ] 1.1 `CP437_HIGH`, `cp437Byte`, `garble` in `scripts/check-encoding.mjs` _(G-61)_
    _Requirements: 1.4, 3.2_
  - [ ] 1.2 `findMojibake` with the fatal UTF-8 decode, and `repairText` _(G-61)_
    _Requirements: 1.1, 1.2, 1.3, 3.1_
  - [ ] 1.3 `lineColumn` and the report line format _(G-61)_
    _Requirements: 2.1, 2.2_

- [ ] 2. CLI (G-61)
  - [ ] 2.1 `main(argv)`: git file list or explicit paths, binary skip, invalid UTF-8 failure _(G-61)_
    _Requirements: 4.1, 4.2, 4.3, 4.4_
  - [ ] 2.2 `--fix`, exit codes 0/1/2 and the crash wrapper _(G-61)_
    _Requirements: 3.1, 3.3, 5.1, 5.2, 5.3_

- [ ] 3. Tests (G-61)
  - [ ] 3.1 Properties 1-6 at `NUM_RUNS` in `scripts/__tests__/check-encoding.test.mjs` _(G-61)_
    _Requirements: 7.3_
  - [ ] 3.2 Examples: `├ù`, `ΓÇö`, a 4-byte emoji, a clean line, and `main` on a temp git repo _(G-61)_
    _Requirements: 1.1, 2.1, 3.3, 4.1, 4.3, 4.4, 5.1, 5.2_
  - [ ] 3.3 Mutation check: each property fails against at least one deliberate mutant; record them
    here _(G-61)_
    _Requirements: 7.4_

- [ ] 4. Wiring (G-61)
  - [ ] 4.1 `.kiro/hooks/encoding-guard.json` (`Stop` + `PostFileSave`), passing `check-hooks.mjs` _(G-61)_
    _Requirements: 6.2, 6.3, 6.4_
  - [ ] 4.2 Separate droppable commit: root `check:encoding` script and `verify:p0` _(G-61)_
    _Requirements: 6.1_

- [ ] 5. Evidence (G-61)
  - [ ] 5.1 Run on `git show 357b172^:docs/kiro-evidence/g54-a11y-reviews.md` (expect 26: 10 U+2014,
    15 U+203A, 1 U+00D7) and on dev (expect 0); paste both outputs in the PR _(G-61)_
    _Requirements: 7.1, 7.2_
