# Implementation Plan

- [x] 1. Spec (this folder)
- [x] 2. Test first: `scripts/__tests__/docs-claims.test.mjs`; see it fail on dev (784, 56 s, 5 s, five hooks, 51 rows)
  - _Requirements: 1.1-1.4, 2.1-2.2, 3.1-3.2, 4.1_
- [x] 3. Fix README (own commit, droppable) and docs/DEVPOST.md
- [x] 4. Mutation check (design.md plan)
- [x] 5. `pnpm test:scripts`, `check:encoding`, `check-hooks`, `kgit check`; PR `Closes #162`
- [x] 6. Review fixes (hades-codex CHANGES 5439419): README placeholders in code spans (Property 7), Devpost replay claim chosen by sentence context, duration guard for decimals and every unit form
  - _Requirements: 1.4, 2.1-2.3, 5.1_
- [x] 7. Review fix (hades-codex CHANGES 3428f75): the 90 s exemption applies only to a sentence about the bound or budget; "an audit that took 90 seconds" fails
  - _Requirements: 2.3, 2.4_
- [x] 8. G-80 (#182): Property 8 test first; see it fail on dev. It failed at `docs/KIRO_WRITEUP.md:16` and also at `:136` ("every night"), which the manual search had missed
  - _Requirements: 6.1-6.4_
- [x] 9. Fix lines 16 and 136 of `docs/KIRO_WRITEUP.md` (own commit, droppable); line 145 also said Patrol PR #1 was unmerged, fixed in the same commit
- [x] 10. Mutation check: drop the qualifier list, drop the `|` split, drop `cron` from `PATROL_WORD`; each must fail. Run: M1 no qualifiers, M2 no `|` split, M3 no `cron`, M4 no list-item split, M5 no "every night", M7 no "by hand", M6 the pre-fix write-up: all 7 fail. M3 and M5 first survived because the seeded property drew from the lists under test; its oracle is now Requirement 6.1's words written out in the test. Then `pnpm test:scripts`, `check:encoding`, `kgit check`; PR `Closes #182`
- [x] 11. Review fix (hades-codex CHANGES dfb4a45): match the schedule word and the qualifier to what they describe (Requirement 6.3, 6.5, 6.6; Property 8b); both review probes as tests; mutants M8-M11
  - _Requirements: 6.3, 6.5, 6.6_
- [x] 12. Review fix (hades-codex CHANGES fa3ab04): a qualifier excuses a claim only when it describes the patrol, the cron or the schedule (Requirement 6.7, limit 6.8; Property 8c); Codex's probe as a test; mutants M12-M14 killed, M8/M10 re-killed with a new 8b case
  - _Requirements: 6.5, 6.7, 6.8_
