# Implementation Plan

- [x] 1. Spec (this folder)
- [x] 2. Test first: `scripts/__tests__/portable-scripts.test.mjs`; see it fail on dev
  - _Requirements: 1.1, 1.2, 2.1-2.4_
- [x] 3. `scripts/with-env.mjs`
- [x] 4. Root `package.json` `test:e2e` (separate, droppable commit)
- [x] 5. Mutation check (design.md plan)
- [x] 6. Run `pnpm test:scripts`, `node scripts/check-hooks.mjs`, then `pnpm test:e2e` and `pnpm verify` on Windows

