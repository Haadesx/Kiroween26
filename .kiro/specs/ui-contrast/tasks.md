# Implementation Plan

- [x] 1. Spec (this folder)
- [x] 2. `apps/web/src/theme/contrast.ts` and `contrast.property.test.ts` (Properties 1-4)
  - _Requirements: 1.1-1.4_
- [x] 3. `apps/web/src/theme/tokens.test.ts` (Properties 5-7); see Property 7 fail on dev at the high-contrast amber figure
  - _Requirements: 2.1-2.4, 4.1-4.2_
- [x] 4. Correct the figure in `base.css` (own commit, droppable)
  - _Requirements: 4.1_
- [x] 5. `apps/web/tests/contrast.pw.ts` (Property 8), both themes
  - _Requirements: 3.1-3.4_
- [x] 6. Mutation check (design.md plan, M1-M10): 10 of 10 killed. Unit mutants M1-M4, M7, M9 failed 8, 7, 1, 2, 2, 1 tests of 43; M5 and M6 failed the token test (4 and 1) and one walk each; M8 failed the default-theme walk (control edge); M10 failed the high-contrast walk's skip-link guard (it started at the task picker)
- [x] 7. Tick haunted-ui task 3.2 and update its Requirement 8 coverage note
- [x] 8. `pnpm --filter @tabquest/web test`, `typecheck`, `test:e2e`, `pnpm lint`, `check:encoding`, `kgit check`; PR `Closes #186`
- [x] 9. Sonar follow-up on PR #187: split the rgb() regex (S5843), no nested template (S4624), no async without await (S7503); mutants M11-M16 6 of 6 killed after two rejection tests were added
- [x] 10. Codex integration note on #187 (#189 adds gradients and an image behind the Tab stops): rendered-pixel fallback (Requirement 3.5, Property 8b); Requirement 3.6 settled pixels; trial merge of #189: the walk now measures every stop and reports one real finding (skip link ring over the lit logo); mutants M17-M21 5 of 5 killed
  - _Requirements: 3.3, 3.5, 3.6_
- [x] 11. Integration with #189 (Night Shift theme): drawn pairs and stated figures re-derived from dev's base.css (desk, manila, `::selection`); two understated comment figures corrected and the skip-link ring moved inside its box, each in a droppable commit; mutants M22-M25 killed; web 340 unit and 55 e2e passed
  - _Requirements: 2.1-2.4, 4.1, 4.2_
