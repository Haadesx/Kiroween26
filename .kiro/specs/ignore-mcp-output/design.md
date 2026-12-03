# Design Document

Add `.playwright-mcp/` to `.gitignore` with a one-line reason. `scripts/__tests__/gitignore.test.mjs` asks git itself
(`git check-ignore --no-index -q <path>`, exit 0 = ignored, 1 = not), so the test checks what git does, not a parse of
the file.

### Property 1 (1.1): every sample MCP path is ignored.
### Property 2 (1.2): sample paths under `.kiro/`, `docs/kiro-evidence/` and `traces/golden/` are not ignored, including
names that contain `playwright-mcp`.

Mutation plan: delete the line (P1 fails); widen it to `*playwright-mcp*` (P2 fails on `docs/kiro-evidence/playwright-mcp-walk.md`).
