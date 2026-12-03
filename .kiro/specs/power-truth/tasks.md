# Implementation Plan

- [x] 1. Spec (this folder)
- [x] 2. Test first: `scripts/__tests__/power-truth.test.mjs`; see it fail on `dev` (the `tabquest-cli` table has no
  `3`, the "never looks at" sentence, Property 5)
  - _Requirements: 1.1-1.4, 2.1-2.2, 3.1-3.4_
- [x] 3. Fix `powers/tabquest-keyboard-audit/skills/tabquest-cli/SKILL.md`
  - _Requirements: 4.1-4.3_
- [x] 4. Mutation check (design.md plan M1-M8)
- [ ] 6. Codex CHANGES 0949a6a: read whole option names (Requirement 3.5, Property 2b); see 2b fail on the old
  regexes; mutants M9-M11
  - _Requirements: 3.2, 3.3, 3.5_
- [ ] 5. `pnpm test:scripts`, `pnpm lint`, `check:encoding`, `kgit check`; PR `Closes #184`
