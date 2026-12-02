# G-39 — Kiro hooks in real Kiro CLI sessions (Windows 11, kiro-cli 3.8.1 V3)

Probes were run as headless sessions (`kiro-cli chat --v3 --no-interactive`), with Kiro saving `packages/core/src/scc.ts` through its own write tool.

## What a PostFileSave hook actually receives

STDIN payload, captured by a probe hook in a trusted workspace:

```json
{"session_id": "sess_dacba078-7c5c-493d-9cf4-1d4a4eb61a83", "hook_event_name": "PostFileSave", "cwd": "D:\\Projects\\TabQuest\\Kiroween26", "file_path": "D:\\Projects\\TabQuest\\Kiroween26\\packages\\core\\src\\scc.ts"}
```

`matcher` is an **unanchored regex tested against that absolute path**. Each probe ran from its own hook file:

| matcher | fired on a core save? |
|---|---|
| `^packages/core/src/` (as merged in #63) | **no** |
| `.*packages.core.src.*` | yes |
| `packages\\core` | yes |
| `(^|[\\/])packages[\\/]core[\\/]src[\\/]` (this fix, decoded from `.kiro/hooks/core-tests.json`) | **yes** — and the web probe `(^|[\\/])apps[\\/]web[\\/]src[\\/]` did not fire |

Other findings:
- One invalid regex in a hook file (for example `*packages*`) disables **every** hook in that file.
- Workspace hooks load only in a trusted workspace. Use `--trust-workspace` for a single headless launch.
- With the fixed matcher, the real `core-tests` command started on Kiro's save (`RUN v5.1.2 …/packages/core`, 03:20:03). In headless mode, a command hook is cut off when the session exits, so long hooks (the test suites) complete in the IDE or an interactive CLI session, not in a one-shot `--no-interactive` run.

## Fix (written by Kiro)

All four matchers in `.kiro/hooks/` now use the separator-agnostic form. `scripts/check-hooks.mjs` asserts that each matcher matches both a POSIX and a Windows absolute path inside its folder, and none outside it.
