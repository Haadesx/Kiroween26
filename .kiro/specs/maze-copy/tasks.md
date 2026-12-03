# Implementation Plan

- [x] 1. Spec (this folder)
- [x] 2. Tests first: Properties 12-13 in `Maze.property.test.tsx`, unit tests in `Maze.test.tsx`; see them fail on dev
  - _Requirements: 1.1-1.3, 2.1-2.2_
- [x] 3. `Maze.tsx`: label and tombstone
- [x] 4. Mutation check (design.md plan): always "every room", count dropped, drawn counted instead of hidden, NO EXIT restored, hidden counted in full graph too; each fails 1-2 tests, tree restored
- [x] 5. `pnpm --filter @tabquest/web test`, `typecheck`, `lint`, `test:e2e`; PR `Closes #122` items 1 and 3
- [x] 6. Codex CHANGES on #172 (finding 1): the toggle does not draw everything the cap folds, so the label splits revealed (R) from folded (F); Requirement 1.2, Property 12 and the golden test compare the DOM before and after the toggle; mutant "F = 0" fails the golden test
  - _Requirements: 1.1-1.4_
- [x] 7. Codex CHANGES on #172 (34eb736): Property 12 and the golden test rejected `/draw them\./`, which matches the correct folded-only label; scope the negative check to `press Show full graph to draw (them|it).` and add a deterministic folded-only unit test (R = 0, F = 4); mutant "folded-only label promises the draw" fails it; no production change
  - _Requirements: 1.2_
