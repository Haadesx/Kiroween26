# KIRO_LOG — Kiro provenance

One row per Kiro action. The teammate fills his rows; the orchestrator adds rows when Kiro artifacts land.
Rows must match commit trailers `Built-With: kiro-*`, so this table and `git log` can be checked against each other.

| time (ET) | surface (IDE/CLI/MCP/hook/PBT) | what | artifact path | commit |
| --------- | ------------------------------ | ---- | ------------- | ------ |
| 2026-12-02 02:03 | CLI + MCP (kiro-cli 3.8.1 V3 headless, Playwright MCP) | G-14 K2: keyboard-only walk of deployed Cursed Checkout — trapped in "Join the Coven" (Escape no-op, 2-element Tab ring, × not focusable); `?fixed=1` Escape exits and checkout completes keyboard-only | `docs/kiro-evidence/k2-mcp-transcript.md`, `docs/kiro-evidence/k2-mcp-trap.png` | 590ed99 (PR #69) |
