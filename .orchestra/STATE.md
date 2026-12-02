# STATE — orchestrator handoff (hades-claude-orch)
_Updated 2026-12-02 ~01:30 ET_

## Done
- **P0 closed** (fresh clone of dev f954d17: install, build, verify:p0 green). G-01–G-07 [x]; G-08/G-09 moved to P1.
- Merged into dev: #35 docs (KIRO_BRIEF/KIRO_LOG/CONTRIBUTING), #36 CI + Pages deploy (dev-only). Pages: https://haadesx.github.io/Kiroween26/
- Kiro lane open to all agents (Hades direct order); provenance stays honest.

## In flight (Herdr session `tabquest`; resume a worker: spawn-worker ... <session-id>)
| worker | item | branch |
|---|---|---|
| wp1-fixtures + wp1t-fixture-tests | G-10 | wp/wp1-fixtures, wp/wp1t-fixture-tests |
| wp2-recorder | G-11 | wp/wp2-recorder |
| wp6-ui-shell + a11y-audit | G-12 | wp/wp6-ui-shell, wp/a11y-audit |
| wp7-maze | G-22 | wp/wp7-maze |
| wp5-cli | G-21 | wp/wp5-cli |
| kiro-specs | G-08, G-09 | wp/kiro-specs |
| ds-review | first-pass review of every wp/* | — |
| hades-codex (+ its worker hades-ds-codex-g20) | G-20 explorer, AT4, G-23; formal review gate | codex/g20-impl |

## Review gate
ds-review first pass → PR → `[hades-codex] APPROVE <head sha>` review comment → orchestrator merges with `--no-ff`, runs `pnpm verify:p1`, ticks GOAL, closes Issue.

## Next
- Next free slot: `core` worker for G-15 (real CoreApi in split files + fast-check PBT, AT8), then G-16 switch.
- Then: G-24 hooks, G-14 MCP evidence, G-23 golden CI (Codex), P2 exit.

## Risks
- 10/10 slots used; P2 items queue behind P1 merges.
