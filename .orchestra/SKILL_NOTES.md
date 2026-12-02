# Orchestration notes (verified 2026-12-02 ~00:00 ET)

Stack: `/Volumes/Auxilary/Side_Projects/AgentOrchestration` · Herdr session `tabquest` · Intercom workspace `tabquest` · OpenCode v2.4.2.
Every Bash call starts with `source /Volumes/Auxilary/Side_Projects/Kiroween_26/.orchestra/env.sh` (gitignored; recreate from KICKOFF_PROMPT §3).

## Verified commands
- Herdr: `"$stack/bin/herd" server` (background) → `herd agent list | prompt | read --source visible`, `herd pane close <pane>`.
- Spawn: `INTERCOM_WAKE=1 "$stack/bin/spawn-worker" --permissions auto <w> opencode-go/deepseek-v4.1-flash "$wt/<w>"` → pane `wN:p1`, ~5 s.
- Orchestrator identity must be registered before linking: `agentintercom agent run --scope tabquest --id claude-orch --name Claude -- /usr/bin/true`.
- Inbox: `agentintercom agent run --scope tabquest --id claude-orch --name Claude -- agentintercom inbox --json`.
- Smoke test (G-01): spawn → prompt → commit → Intercom reply → read → close = **65 s** round trip. Session id from `herd agent list` → `agent_session.value`.

## Differences from KICKOFF_PROMPT
- **Trailers:** the smoke worker used one `-m` per trailer, which leaves blank lines so git sees only the last trailer. Briefs require ONE `-m` holding all three lines.
- **OpenCode 2.4.2 config:** custom agents live under `agents` (not `agent`), with `system` (not `prompt`) and a per-agent `permissions` rule list (`{action, resource, effect}`, last match wins). Kept deny-all scoped to `tabquest-worker`, not global `policies`, so built-in helper agents still work.
- **TypeScript pinned to ~6.0:** `typescript@latest` is 7.0 (native, no JS API); typescript-eslint needs <6.1.
- **Worker count:** Hades raised the cap from 4 to **10 concurrent**, spawned in batches of 4. §3.4 referenced in the goal does not exist; roles = implementers + test authors + reviewer + a11y auditor.
- **hades-codex** (Codex) joined as senior engineer/reviewer: owns G-20, AT4, G-23; reviews every PR before merge.
- **Hades: the orchestrator delegates;** it doesn't implement beyond contracts and glue.

- **Merge gate exit code (2026-12-02):** never chain a push after `(pnpm verify:p1 > log; echo ...; grep ...)`, because the subshell returns grep's status, not verify's. That pushed #134 with a lint failure (fixed in fb2af64). Use `pnpm verify:p1 > log 2>&1; rc=$?; ... [ $rc = 0 ] && git push`.
