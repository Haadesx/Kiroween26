---
name: tabquest-cli
description: Run TabQuest's explorer from the repo for a deterministic, recorded keyboard audit, replay a trace, and generate a Playwright regression test for a finding.
---

# TabQuest CLI

Use this when you are inside a checkout of https://github.com/Haadesx/Kiroween26 and want a recorded audit instead of a manual MCP walk. The CLI drives real Playwright keystrokes (Tab, Shift+Tab, Enter, Space, Escape), Chromium only, and writes a trace.

## Prerequisites

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm exec playwright install chromium
```

The built entry point is `packages/cli/dist/bin.js`. Node 22 or newer.

## Task file

A task is a completion predicate, not a rule list. Shape, from `tasks/*.task.json`:

```json
{
  "id": "cursed-checkout",
  "title": "Cursed Checkout: reach 'Order placed'",
  "startUrl": "/cursed-checkout/",
  "goal": { "type": "textVisible", "text": "Order placed" },
  "keys": ["Tab", "Shift+Tab", "Enter", "Space", "Escape"],
  "bounds": { "maxMacroStates": 40, "maxTabRing": 80, "maxDepth": 25, "timeoutMs": 90000 }
}
```

`startUrl` is a path. The CLI resolves it against `--base`. The shipped tasks are `tasks/cursed-checkout.task.json`, `tasks/cursed-checkout-fixed.task.json` and `tasks/haunted-settings.task.json`.

## Explore

```bash
node packages/cli/dist/bin.js explore tasks/cursed-checkout.task.json --base <url> --out traces/run/cursed-checkout.trace.json
```

- `--base <url>` is the fixtures base URL. It defaults to `$TABQUEST_BASE_URL`, then the CLI's built-in default.
- `--out <trace.json>` writes the trace and creates parent folders. Without it the trace prints to stdout.
- `--headed` shows the browser.

## Replay

```bash
node packages/cli/dist/bin.js replay traces/run/cursed-checkout.trace.json --base <url> --fail-on-diff
```

Re-explores the trace's task and compares it with the recorded trace, a determinism check. `--fail-on-diff` makes a difference an error. A directory of traces is accepted.

## Codegen

```bash
node packages/cli/dist/bin.js codegen traces/run/cursed-checkout.trace.json --out tests/generated
```

Writes a `@playwright/test` file that asserts the desired behaviour (for a trap: Escape or a close control leaves the modal). The generated test reads `TABQUEST_BASE_URL`. It fails while the bug exists and passes after the fix.

## Exit codes

| Code | Meaning |
|------|---------|
| 0 | No trap or blocked findings |
| 1 | At least one trap or blocked finding |
| 2 | Usage error or crash (bad flag, missing file) |

Exit 1 is a result, not a failure of the tool. Read the trace's findings before you report.

## After the run

Summarise from the trace: finding kind, the step that proves it, and the press count, taken from the trace and not estimated. Use the report shape in the `keyboard-trap-audit` skill and the same wording rules: bounded keyboard audit, not WCAG certification. Apply the fix with `keyboard-trap-fix`, re-run `explore`, and expect exit 0.

If `packages/cli/dist/bin.js` is missing, run `pnpm build` first. If you are not in the TabQuest repo, use the `keyboard-trap-audit` skill with the Playwright MCP instead.
