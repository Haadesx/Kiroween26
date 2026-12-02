# KIRO_LOG — Kiro provenance

One row per Kiro action. The teammate fills his rows; the orchestrator adds rows when Kiro artifacts land.
Rows must match commit trailers `Built-With: kiro-*`, so this table and `git log` can be checked against each other.

| time (ET) | surface (IDE/CLI/MCP/hook/PBT) | what | artifact path | commit |
| --------- | ------------------------------ | ---- | ------------- | ------ |
| 2026-12-02 02:03 | CLI + MCP (kiro-cli 3.8.1 V3 headless, Playwright MCP) | G-14 K2: keyboard-only walk of deployed Cursed Checkout — trapped in "Join the Coven" (Escape no-op, 2-element Tab ring, × not focusable); `?fixed=1` Escape exits and checkout completes keyboard-only | `docs/kiro-evidence/k2-mcp-transcript.md`, `docs/kiro-evidence/k2-mcp-trap.png` | 590ed99 (PR #69) |
| 2026-12-02 02:04–02:08 | CLI (kiro-cli 3.8.1 V3, `--mode spec`), session `sess_1ba19cf4` | G-38: authored new spec `backwards-wisp` (EARS requirements, 8 correctness properties, tasks) | `.kiro/specs/backwards-wisp/` | 35eaa1a |
| 2026-12-02 02:09–02:13 | CLI (spec mode), session `sess_45a99e6b` | G-38: revised the spec after review (ring wrap-around never flagged, Property 7 restated, NodeId tile lookup, sigil aria wording, smoke task) | `.kiro/specs/backwards-wisp/` | 35eaa1a |
| 2026-12-02 02:13–02:23 | CLI + PBT, session `sess_a5481bbb` | G-38: executed tasks 1–8 — `backwardsFocus.ts` + 8 fast-check properties (200 runs), step text, maze sigil, findings summary, e2e (keyboard, reduced motion, axe both themes), smoke script | `apps/web/src/trace/backwardsFocus.ts`, `apps/web/tests/*.pw.ts` | 3c2f5e8 |
| 2026-12-02 02:28–02:30 | CLI + PBT, session `sess_9303dd11` | G-38: fixed the non-transitive row comparator found by hades-codex (anchored rows, total order), Property 9 record-order independence, spec task 10 | `apps/web/src/trace/backwardsFocus.ts`, `.kiro/specs/backwards-wisp/` | ec57033 |
| 2026-12-02 02:48–02:50 | CLI + PBT, session `sess_b1afc48e` | G-38: fixed coincident-position false hint (same session also resolved the #72 maze merge, a9dec3c) (Property 10) after hades-codex review | `apps/web/src/maze/Maze.tsx`, `apps/web/src/trace/backwardsFocus.ts` | f43894a |
| 2026-12-02 02:54–02:55 | CLI (kiro-cli 3.8.1 V3), session `sess_caae99e7` | G-47: built Kiro Power `tabquest-keyboard-audit` (plugin.json, Playwright mcp.json, 3 skills, README) | `powers/tabquest-keyboard-audit/` | daa19f2 |
| 2026-12-02 02:56 | CLI powers install + chat (claude-haiku-5.5) | G-47: `kiro-cli powers install` OK; power activated on a keyboard-trap question from an unrelated folder and loaded 2 skills | `docs/kiro-evidence/g47-power-activation.md` | daa19f2 |
| 2026-12-02 03:32 | CLI, session `sess_e95f2d67` | G-38: after dev's golden traces landed, fixed the backwards e2e helper (golden trace shadowed the sample); Kiro also resolved the #74 merge in that branch | `apps/web/tests/helpers.ts` | 71a00c9 |
| 2026-12-02 03:34 | CLI, session `sess_e217d11f` | G-47: corrected the tabquest-cli skill against the real source (exit 0 vs truncated, exact trap/completed codegen) after hades-codex review | `powers/tabquest-keyboard-audit/skills/tabquest-cli/SKILL.md` | dc9172f |
| 2026-12-02 03:25–03:32 | CLI `--trust-workspace`, session `sess_7a8e786e` | G-48: new spec `github-action` + executed tasks — composite `action.yml`, summarize.mjs (+12 node:test incl. property loops), dogfood workflow, docs/ACTION.md; validated on real traces locally | `action.yml`, `scripts/action/`, `.kiro/specs/github-action/` | d3fcc4e |
| 2026-12-02 04:48 | CLI (claude-haiku-5.5), session `sess_bbfe3fb1` | G-48: fixed pnpm version resolution in action.yml after the first real GitHub runner failed | `action.yml`, `.kiro/specs/github-action/` | 80a3755 |
