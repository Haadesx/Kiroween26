# G-47 — Kiro Power activation test

Installed with `kiro-cli powers install ./powers/tabquest-keyboard-audit` → `Installed power "tabquest-keyboard-audit"`.
Then, from an unrelated empty folder (no TabQuest steering), `kiro-cli chat --v3 --no-interactive --model claude-haiku-5.5 --trust-tools=read,kiro_powers` was asked about a promo modal keyboard trap. Raw output, ANSI codes stripped:

```
No Kiro power or skill was loaded before your message. I'm loading the two TabQuest skills that cover this question now.
[tool] Kiro Powers
[tool] Kiro Powers
[tool] status: InProgress
[tool] status: Completed
[tool] status: InProgress
[tool] status: Completed
The TabQuest plugin (`tabquest-keyboard-audit`) was not loaded before your message. I loaded its `keyboard-trap-audit` and `keyboard-trap-fix` skills for this answer. I have not run an audit on your checkout.

- **Decide with a key walk.** Load the promo page, then press only Tab, Shift+Tab, Enter, Space, and Escape. Snapshot after each press and log the focused element and its container.
- **Trap:** focus cycles inside the modal and none of Escape, Enter/Space on a Close button, or Shift+Tab to a close control leaves it.
- **Intentional loop:** focus cycles inside the modal, but Escape or a keyboard-operable Close control closes it and returns focus to the element that opened it. This is correct behavior, not a trap.
- **Also check for focus lost:** if the modal closes and focus lands on `body`, the next Tab restarts from the top. That is a separate bug from a trap.
- **Fix the exit, not the containment:** make the close control a real `<button>` with an accessible name, handle Escape, and call `opener.focus()` on close. A native `<dialog>` opened with `showModal()` handles most of this.
- **Verify by replay:** reload, replay the same key sequence, and confirm the modal closes and focus returns to the opener. Report results as a bounded keyboard audit, not WCAG certification.
```

A first run without `kiro_powers` trusted matched the same power and skills but could not load them in non-interactive mode (permission), which is why the flag is needed headless.
