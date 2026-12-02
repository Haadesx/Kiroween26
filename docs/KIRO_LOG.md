# KIRO_LOG — Kiro provenance

One row per Kiro action. The teammate fills his rows; the orchestrator adds rows when Kiro artifacts land.
Rows must match commit trailers `Built-With: kiro-*`, so this table and `git log` can be checked against each other.

| time (ET) | surface (IDE/CLI/MCP/hook/PBT) | what | artifact path | commit |
| --------- | ------------------------------ | ---- | ------------- | ------ |
| 2026-12-02 02:03 | CLI + MCP (kiro-cli 3.8.1 V3 headless, Playwright MCP) | G-14 K2: keyboard-only walk of deployed Cursed Checkout — trapped in "Join the Coven" (Escape no-op, 2-element Tab ring, × not focusable); `?fixed=1` Escape exits and checkout completes keyboard-only | `docs/kiro-evidence/k2-mcp-transcript.md`, `docs/kiro-evidence/k2-mcp-trap.png` | 590ed99 (PR #69) |
| 2026-12-02 02:54–02:55 | CLI (kiro-cli 3.8.1 V3), session `sess_caae99e7` | G-47: built Kiro Power `tabquest-keyboard-audit` (plugin.json, Playwright mcp.json, 3 skills, README) | `powers/tabquest-keyboard-audit/` | daa19f2 |
| 2026-12-02 02:56 | CLI powers install + chat (claude-haiku-5.5) | G-47: `kiro-cli powers install` OK; power activated on a keyboard-trap question from an unrelated folder and loaded 2 skills | `docs/kiro-evidence/g47-power-activation.md` | daa19f2 |
| 2026-12-02 03:34 | CLI, session `sess_e217d11f` | G-47: corrected the tabquest-cli skill against the real source (exit 0 vs truncated, exact trap/completed codegen) after hades-codex review | `powers/tabquest-keyboard-audit/skills/tabquest-cli/SKILL.md` | dc9172f |
