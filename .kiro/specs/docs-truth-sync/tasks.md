# Implementation Plan

- [x] 1. Spec: requirements, design, tasks (this folder)
- [x] 2. Test first: `scripts/__tests__/docs-truth.test.mjs`; run it on current `dev` and see P1 to P4 fail
  - _Requirements: 1.1-1.4, 2.1-2.5_
- [x] 3. Fix `AGENTS.md`, `CONTRIBUTING.md`, `docs/PROVENANCE.md` (Requirement 1)
- [x] 4. Fix `product.md` and `tech.md` against the Decision and `classify.ts` (Requirement 2)
- [x] 5. Mutation check: three mutants from design.md each fail the test; restore
- [x] 6. `pnpm -s check:encoding`, `pnpm test:scripts`, `node scripts/check-hooks.mjs`, `kgit check`; PR with `Closes #<issue>`
- [x] 7. Review fixes (hades-codex CHANGES ec85b5d): extract the vocabulary field instead of known tokens (Req 1.4), pin the blur-to-body negative rule in both steering files (Req 2.3, Property 5), correct the KIRO_LOG surface to `IDE (Kiro IDE)`
  - _Requirements: 1.4, 2.3_
