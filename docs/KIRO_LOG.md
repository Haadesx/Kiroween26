# KIRO_LOG — Kiro provenance

One row per Kiro action. The teammate fills his rows; the orchestrator adds rows when Kiro artifacts land.
Rows must match commit trailers `Built-With: kiro-*`, so this table and `git log` can be checked against each other.

| time (ET) | surface (IDE/CLI/MCP/hook/PBT) | what | artifact path | commit |
| --------- | ------------------------------ | ---- | ------------- | ------ |
