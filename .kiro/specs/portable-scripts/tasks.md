# Implementation Plan

- [ ] 1. Spec (this folder)
- [ ] 2. Test first: `scripts/__tests__/portable-scripts.test.mjs`; see it fail on dev
  - _Requirements: 1.1, 1.2, 2.1-2.4_
- [ ] 3. `scripts/with-env.mjs`
- [ ] 4. Root `package.json` `test:e2e` (separate, droppable commit)
- [ ] 5. Mutation check (design.md plan)
- [ ] 6. Run `pnpm test:scripts`, `node scripts/check-hooks.mjs`, then `pnpm test:e2e` and `pnpm verify` on Windows
