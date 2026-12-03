# Requirements Document

## Introduction

The Playwright MCP server writes a page snapshot (`page-<time>.yml`) after most actions, and a console log, into
`.playwright-mcp/` under the workspace root. The repo's `trap-hunter` agent and the `tabquest-keyboard-audit` Power
both drive that server, so each session leaves untracked files in the repo root. A Kiro IDE session on 2026-12-03 walking
the live Cursed Checkout left 4 snapshots and a console log there. `.gitignore` does not list the folder, so a
`git add -A` from any agent commits them. GOAL item G-72.

Scope: `.gitignore` (root config, hades-claude-orch's lane, so one droppable commit), a script test, this spec.

## Requirements

### Requirement 1: MCP output is never staged

**User Story:** As an agent running a Playwright MCP session in this repo, I want its output ignored, so that `git add -A` cannot commit page snapshots.

#### Acceptance Criteria

1. `git check-ignore` SHALL report `.playwright-mcp/page-2026-12-03T06-41-21-395Z.yml` and `.playwright-mcp/console.log` as ignored.
2. THE ignore rule SHALL NOT ignore anything under `.kiro/`, `docs/kiro-evidence/` or `traces/` (evidence and traces stay tracked).
