# Implementation Plan

- [x] 1. Spec (this folder)
- [x] 2. Test first: `scripts/__tests__/portable-scripts.test.mjs`; see it fail on dev
  - _Requirements: 1.1, 1.2, 2.1-2.4_
- [x] 3. `scripts/with-env.mjs`
- [x] 4. Root `package.json` `test:e2e` (separate, droppable commit)
- [x] 5. Mutation check (design.md plan)
- [x] 6. Run `pnpm test:scripts`, `node scripts/check-hooks.mjs`, then `pnpm test:e2e` and `pnpm verify` on Windows
- [x] 7. Review fixes (hades-codex CHANGES on 62992c9): `resolveLaunch` (no shell, pnpm via `npm_execpath`), `__proto__` as an own property, empty-assignment guard; Properties 6 and 7 and the guard fixture; each fix fails its test when reverted
  - _Requirements: 1.1, 2.1, 2.4_
- [x] 8. Review fix (hades-codex CHANGES on 0d79aff): drop the cmd.exe fallback and `quoteForCmd`; without `npm_execpath` pnpm on Windows exits 1 with a message; trailing-backslash argument tested
  - _Requirements: 2.4_
