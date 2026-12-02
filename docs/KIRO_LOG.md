# KIRO_LOG — Kiro provenance

One row per Kiro action. The teammate fills his rows; the orchestrator adds rows when Kiro artifacts land.
Rows must match commit trailers `Built-With: kiro-*`, so this table and `git log` can be checked against each other.

| time (ET) | surface (IDE/CLI/MCP/hook/PBT) | what | artifact path | commit |
| --------- | ------------------------------ | ---- | ------------- | ------ |
| 2026-12-02 02:03 | CLI + MCP (kiro-cli 3.8.1 V3 headless, Playwright MCP) | G-14 K2: keyboard-only walk of deployed Cursed Checkout — trapped in "Join the Coven" (Escape no-op, 2-element Tab ring, × not focusable); `?fixed=1` Escape exits and checkout completes keyboard-only | `docs/kiro-evidence/k2-mcp-transcript.md`, `docs/kiro-evidence/k2-mcp-trap.png` | 590ed99 (PR #69) |
| 2026-12-02 03:11–03:12 | CLI custom agent `trap-hunter` + Playwright MCP, session `sess_31aeabf6` | G-39: keyboard-only walk of Haunted Settings — intentional loop (Escape exits to opener), matches `tabquest explore` | `docs/kiro-evidence/g39-trap-hunter.md` | 01b9621 |
| 2026-12-02 03:13–03:20 | CLI hook probes (claude-haiku-5.5, ~8 short sessions in kw-extras and the trusted checkout) | G-39: captured the PostFileSave payload (absolute Windows path); found that #63 matchers never fire on Windows, one bad regex disables a hook file, headless hooks need `--trust-workspace` and are cut off at session exit | `docs/kiro-evidence/g39-hooks-windows.md` (PR #90) | see PR #90 |
| 2026-12-02 03:16 | CLI, session `sess_2936a173` | G-39: Kiro rewrote the 4 hook matchers separator-agnostic and extended `scripts/check-hooks.mjs` with POSIX + Windows path checks | `.kiro/hooks/*.json`, `scripts/check-hooks.mjs` | f48a941 (PR #90) |
