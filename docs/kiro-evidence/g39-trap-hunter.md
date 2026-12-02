# G-39 — the `trap-hunter` custom agent in a real Kiro session

Agent: `.kiro/agents/trap-hunter.json` (from #63). It was run with `kiro-cli chat --v3 --no-interactive --agent trap-hunter --require-mcp-startup --trust-tools=@playwright,read,shell` on 2026-12-02, 03:11–03:12 ET (session `sess_31aeabf6`), against the deployed Haunted Settings fixture, then asked to compare its walk with `tabquest explore`. Raw final report (ANSI codes stripped):

**URL:** https://haadesx.github.io/Kiroween26/fixtures/haunted-settings/ (the `startUrl` of `tasks/haunted-settings.task.json`, resolved under the base you gave).

**Key sequence:** `Tab ×6, Enter, Tab ×3, Escape`, from a fresh page load.

I read the active element from a page snapshot after each press. The dialog column says whether that element was inside an open dialog. The URL never changed from the one above.

| # | Key | Active element | In dialog |
|---|---|---|---|
| 1 | Tab | link "Skip to settings" | no |
| 2 | Tab | link "☾Hollow Hunters Supply" | no |
| 3 | Tab | combobox "Gear tier" | no |
| 4 | Tab | checkbox "Salt supply alerts" | no |
| 5 | Tab | spinbutton "Nightly ward radius (metres)" | no |
| 6 | Tab | button "Change familiar" | no |
| 7 | Enter | combobox "Familiar" | yes, "Choose your familiar" |
| 8 | Tab | button "Confirm" | yes |
| 9 | Tab | button "Cancel" | yes |
| 10 | Tab | combobox "Familiar" (back to the position from press 7) | yes |
| 11 | Escape | button "Change familiar" | no, the dialog is gone |

**Where focus gets stuck:** nowhere. The dialog's Tab ring has 3 positions: Familiar, Confirm, Cancel. Press 10 returns to the press-7 position, so Tab wraps inside the dialog.

**How to leave:** Escape (press 11) closes the dialog and puts focus back on the opener, "Change familiar". Confirm and Cancel are also keyboard-operable buttons, but I did not press them.

**TabQuest comparison:** `explore` exited 0. The trace is at `D:\Projects\TabQuest\trap-hunter-haunted.trace.json`. It recorded 2 macro states, 13 nodes, 162 presses, 6139 ms, and `truncated: false`.
- **`intentional-loop`:** the container is "Choose your familiar", over 3 nodes (Familiar select, Confirm, Cancel). That matches presses 7–10. Its replay is `Shift+Tab, Shift+Tab, Enter`. That reaches the opener, which is press 6, and opens the dialog, which is press 7. The trace has Escape edges from all three dialog nodes to node `94aac0a4#6`, the "Change familiar" button. That matches press 11.
- **No `trap` finding.**
- **`completed`:** "Settings saved" is reached in 2 presses, `Shift+Tab, Enter`. I did not test this.

The two agree, so I have nothing to reconcile. I believe the trace on the Escape exit because press 11 shows the same result in a real browser.

**What I did not test:**
- The Shift+Tab ring inside the dialog.
- Escape from Confirm or Cancel. I pressed it only from the Familiar combobox.
- Activating Confirm or Cancel.
- Opening the dropdown inside the select.
- Save settings and the "Settings saved" goal.
- TabQuest's 2-press `completed` replay.

This is a bounded walk of one page and not an accessibility audit. The page console showed 1 error that I did not open.

I deleted the `.playwright-mcp/` snapshot folder the browser tool created in the workspace. I left the trace file you asked for, and `git status` is clean.

## Related

The hook findings from the same G-39 sessions (Windows absolute-path matchers, Kiro's fix f48a941) are in PR #90 and `docs/kiro-evidence/g39-hooks-windows.md`.
