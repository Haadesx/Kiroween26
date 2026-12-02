# KIRO_LOG — Kiro provenance

One row per Kiro action. The teammate fills his rows; the orchestrator adds rows when Kiro artifacts land.
Rows must match commit trailers `Built-With: kiro-*`, so this table and `git log` can be checked against each other.

| time (ET) | surface (IDE/CLI/MCP/hook/PBT) | what | artifact path | commit |
| --------- | ------------------------------ | ---- | ------------- | ------ |
| 2026-12-02 02:03 | CLI + MCP (kiro-cli 3.8.1 V3 headless, Playwright MCP) | G-14 K2: keyboard-only walk of deployed Cursed Checkout — trapped in "Join the Coven" (Escape no-op, 2-element Tab ring, × not focusable); `?fixed=1` Escape exits and checkout completes keyboard-only | `docs/kiro-evidence/k2-mcp-transcript.md`, `docs/kiro-evidence/k2-mcp-trap.png` | 590ed99 (PR #69) |
| 2026-12-02 03:25–03:32 | CLI `--trust-workspace`, session `sess_7a8e786e` | G-48: new spec `github-action` + executed tasks — composite `action.yml`, summarize.mjs (+12 node:test incl. property loops), dogfood workflow, docs/ACTION.md; validated on real traces locally | `action.yml`, `scripts/action/`, `.kiro/specs/github-action/` | d3fcc4e |
| 2026-12-02 04:48 | CLI (claude-haiku-5.5), session `sess_bbfe3fb1` | G-48: fixed pnpm version resolution in action.yml after the first real GitHub runner failed | `action.yml`, `.kiro/specs/github-action/` | 80a3755 |
