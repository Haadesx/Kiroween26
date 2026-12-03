# Tasks: line endings (G-62, #48)

- [ ] 1. Test first (G-62)
  - [ ] 1.1 `scripts/__tests__/line-endings.test.mjs` with Properties 1-4 (fast-check, `NUM_RUNS`).
    Run it on dev before the fix and record which properties fail _(G-62)_
    _Requirements: 3.1-3.4_

- [ ] 2. Attributes (G-62)
  - [ ] 2.1 `.gitattributes`: `* text=auto eol=lf` and case-insensitive `binary` lines for images and
    fonts _(G-62)_
    _Requirements: 1.1, 1.4_
  - [ ] 2.2 `git add --renormalize .`; check that the only change is the CR at line 62 of
    `.kiro/specs/github-action/tasks.md` and that `contracts.sha` is unchanged _(G-62)_
    _Requirements: 2.2, 2.3_

- [ ] 3. Verify (G-62)
  - [ ] 3.1 Mutation check: no attributes file; `eol=lf` removed; the binary lines in lower case only.
    Each must fail a property _(G-62)_
  - [ ] 3.2 After pushing, make a real CRLF clone of the branch from GitHub on Windows and run
    `pnpm install`, `node scripts/check-contracts.mjs` and `pnpm verify:p0`; paste the output in the PR _(G-62)_
    _Requirements: 1.2, 1.3_
