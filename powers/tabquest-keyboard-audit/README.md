# tabquest-keyboard-audit

A Kiro Power (Agent Plugins format) that teaches Kiro to audit a page keyboard-only, find keyboard traps, fix them, and prove the fix. It bundles the Playwright MCP server and four skills.

It is a bounded keyboard audit. It is not WCAG certification.

## What is inside

| Path | Purpose |
|------|---------|
| `plugin.json` | Manifest: name, version, description, author, activation keywords |
| `mcp.json` | Playwright MCP server (`npx @playwright/mcp@0.0.86`) |
| `skills/keyboard-trap-audit/` | Walk a page with Tab, Shift+Tab, Enter, Space, Escape; classify trap, intentional loop, blocked, focus lost; stop rules; report shape |
| `skills/keyboard-trap-fix/` | Fix patterns with code, and how to verify by replaying the same keys |
| `skills/tabquest-cli/` | Run TabQuest's explorer for a recorded audit, replay it, generate a Playwright regression test |
| `skills/keyboard-trap-ci/` | Add TabQuest's GitHub Action (`uses: Haadesx/Kiroween26@<ref>`) to a workflow so a pull request fails on traps; task files, job summary, exit codes 0/1/2/3, why an inconclusive run fails |

## Activation keywords

keyboard trap, focus trap, keyboard navigation, keyboard accessibility, focus order, focus lost, modal accessibility, tab order, tabindex, WCAG 2.1.2, escape key, tabquest, github action, ci accessibility, keyboard trap ci, github actions accessibility, pull request accessibility check.

## Install

Kiro IDE:

1. Open the Powers panel and choose **Add Custom Power**.
2. Choose **Import power from a repository URL** (named **Import power from GitHub** before Kiro IDE 1.4.236).
3. Enter the URL of this directory:
   `https://github.com/Haadesx/Kiroween26/tree/main/powers/tabquest-keyboard-audit`
   A URL that names no branch installs from `main`. While the power is only on another branch, use that branch in the URL, for example `.../tree/dev/powers/tabquest-keyboard-audit`.
4. Click **Install**.

From a local clone (works before the power is pushed):

1. `git clone https://github.com/Haadesx/Kiroween26 && cd Kiroween26`
2. Powers panel, **Add Custom Power**, **Import power from a folder**, select `powers/tabquest-keyboard-audit`, **Install**.
3. Kiro CLI alternative: `kiro-cli powers install ./powers/tabquest-keyboard-audit`, or `/powers install ./powers/tabquest-keyboard-audit` in a chat.

The MCP server is managed by Kiro and namespaced (for example `power-tabquest-keyboard-audit-playwright`). It needs Node and network access for `npx`.

Remove it with `kiro-cli powers uninstall tabquest-keyboard-audit`, or **Uninstall** in the Powers panel.

## Example

```
You:  My checkout modal won't close with the keyboard. Audit https://example.test/checkout for a keyboard trap.
Kiro: [keyboard-trap-audit] Tab x6 reaches Checkout, Enter opens "Join the Coven"; Tab loops Email -> Join; Escape does nothing, no Close control in the ring. Verdict: TRAP at step 10.
You:  Fix it. Kiro: [keyboard-trap-fix] Close is now <button aria-label="Close"> and Escape returns focus to Checkout; the same 10 keys now leave the modal.
```

## Security

The Playwright MCP server runs locally with your user's access. Review it before installing, and only audit pages you own or may test.
