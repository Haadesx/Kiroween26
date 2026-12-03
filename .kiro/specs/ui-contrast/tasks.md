# Implementation Plan

- [x] 1. Spec (this folder)
- [ ] 2. `apps/web/src/theme/contrast.ts` and `contrast.property.test.ts` (Properties 1-4)
  - _Requirements: 1.1-1.4_
- [ ] 3. `apps/web/src/theme/tokens.test.ts` (Properties 5-7); see Property 7 fail on dev at the high-contrast amber figure
  - _Requirements: 2.1-2.4, 4.1-4.2_
- [ ] 4. Correct the figure in `base.css` (own commit, droppable)
  - _Requirements: 4.1_
- [ ] 5. `apps/web/tests/contrast.pw.ts` (Property 8), both themes
  - _Requirements: 3.1-3.4_
- [ ] 6. Mutation check (design.md plan, M1-M10)
- [ ] 7. Tick haunted-ui task 3.2 and update its Requirement 8 coverage note
- [ ] 8. `pnpm --filter @tabquest/web test`, `typecheck`, `test:e2e`, `pnpm lint`, `check:encoding`, `kgit check`; PR `Closes #186`
