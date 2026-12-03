# Ace editor traps Tab — reproduced locally, before and after

Ace is the code editor behind Cloud9 and a long tail of "edit this config" pages, documentation
playgrounds and admin screens. With its default settings it treats Tab as "indent", so a keyboard user
who tabs into the editor cannot tab out again with any of the keys this audit presses (Tab, Shift+Tab,
Enter, Space, Escape). `before.html` is that default. `after.html` is the same pinned version with the
editor's own opt-in keyboard-accessibility mode switched on, and the trap finding is gone.

## What the bug is

Ace captures Tab for indentation. The problem is the exit: Tab indents, Shift+Tab outdents, Escape only
closes a popup, and Enter and Space stay put. A keyboard-only user who does not already know the
editor's own shortcut is stuck inside the editor, and the goal of the page sits after it.

The editor documents the way out in the source of the option itself: `enableKeyboardAccessibility`
sets the hidden input's `tabindex` to -1, makes the editor container focusable, and its own comment says
the mode will "Prevent tab-trapping". With that mode on, focus parks on the editor container, Enter
enters the editor, Esc returns focus to the container, and the next Tab continues down the page.

## Who it affects

Any page that embeds a default Ace editor and continues the keyboard journey after it: a form below the
editor, a "save" button, a next step. The editor is fine for the person typing code and a dead end for
the person trying to leave it. It is also a markup-invisible problem: the editor is a real textbox with
a real role, so nothing in the HTML looks wrong — only pressing the keys shows it.

## Public sources

| Source                                                                                                                                        | Date                        | What it shows                                                                                                                                                                                                                         |
| --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ajaxorg/ace#3149 — "Accessibility: Ace traps the Tab key, so keyboard users cannot escape"](https://github.com/ajaxorg/ace/issues/3149)       | opened 2016-11-25, closed 2023-04-12 | The bug report in the library's own tracker: "If you have Ace in a form, and you are tabbing through the form from field to field, then once you get into Ace, you are stuck". It proposes a non-capturing mode that Tab can leave. |
| [ajaxorg/ace#5114 — "Add option to prevent keyboard focus trapping"](https://github.com/ajaxorg/ace/pulls/5114)                                | merged 2023-04-12           | The library's own fix and its description of the resulting behaviour: "When `preventKeyboardTrapping = true` focus will be set to the div containing the Ace content ... After pressing `Esc` they can freely tab/shift-tab though the page again." |
| [Ace v1.32.7 `src/editor.js`, `enableKeyboardAccessibility` setter](https://github.com/ajaxorg/ace/blob/v1.32.7/src/editor.js#L2932-L2935)      | tag v1.32.7                 | First-party source of the option used in `after.html`; the comment on that branch reads "If keyboard a11y mode is enabled we: ... Prevent tab-trapping."                                                                              |
| [ace-builds@1.32.7 on jsDelivr](https://cdn.jsdelivr.net/npm/ace-builds@1.32.7/src-min-noconflict/ace.js)                                      | published version           | The exact code loaded by both pages; BSD-3-Clause licence in the package.                                                                                                                                                             |

## Exact versions

- `ace-builds@1.32.7`, loaded from `https://cdn.jsdelivr.net/npm/ace-builds@1.32.7/src-min-noconflict/`
  (`ace.js`, plus `mode-javascript.js` and `theme-textmate.js` from the same pinned package). Licence:
  BSD-3-Clause.
- Chromium 1223 (Playwright 1.65.2) from this repository's `pnpm exec playwright install chromium`.
- Node 22, pnpm 10.27.0, `pnpm build` from the repository root.
- Recorded 2026-12-03.

## Reproduce it

The pages are plain static HTML; serve the parent folder and point the CLI at it. Nothing third-party is
automated — only the pinned editor library is downloaded by the browser.

```sh
python3 -m http.server 47391          # run from examples/real-world/
pnpm tabquest explore examples/real-world/ace-tab-trapping/task.before.json \
  --base http://127.0.0.1:47391 --out examples/real-world/ace-tab-trapping/before.trace.json
pnpm tabquest explore examples/real-world/ace-tab-trapping/task.after.json \
  --base http://127.0.0.1:47391 --out examples/real-world/ace-tab-trapping/after.trace.json
```

The task asks for the text "Terms accepted", which only appears after the "Show the terms" link below the
editor is activated, so the journey has to get past the editor.

## What TabQuest reported before (`before.html`, exit code 1)

```
stats: 1 macro states · 7 nodes · 70 presses · 3568 ms
findings: 2
  trap — Keyboard trap: focus cycles through 1 control(s) ('textarea' textbox). The tested keys offer no route to page-level focus or the goal. Reverse-ring mismatch: Shift+Tab from <textarea> textbox reached <textarea> textbox but the Tab ring predicts 'Skip to the notes' link.
  completed — Task completed keyboard-only in 3 key presses.
```

Every key the audit presses, from the editor's textbox, returns to the same textbox:

```
Enter -> itself   Escape -> itself   Shift+Tab -> itself   Space -> itself   Tab -> itself
```

The second finding, `completed` in `Shift+Tab`, `Shift+Tab`, `Enter`, is the backwards route: Shift+Tab
from `<body>` wraps to "Back to the top", then to "Show the terms". A user who tabs forward into the
editor is stuck; a user who starts by tabbing backwards can go around it. Both facts are in the trace.

## What TabQuest reported after (`after.html`, exit code 0)

```
stats: 1 macro states · 9 nodes · 112 presses · 5737 ms
findings: 1
  completed — Task completed keyboard-only in 3 key presses.
```

No `trap` finding. The editor now has two focus stops of its own, and Tab moves on from the second:

```
'Editor content, press Enter to start editing, press Escape to exit' [div]  Tab       -> 'Show the terms' link
'Editor content, press Enter to start editing, press Escape to exit' [div]  Shift+Tab -> 'Editor gutter, ...' [div]
```

## Honest limits of this reproduction

- **The fix is configuration, not a version upgrade.** Both pages load `ace-builds@1.32.7`; the
  "after" page only adds `editor.setOption('enableKeyboardAccessibility', true)`. Nobody should read this
  as "1.32.7 is broken and 1.32.8 fixes it".
- **Once you are typing, Tab is captured again — by design.** After Enter inside the editor the trace
  shows the caret textbox ("Cursor at row 1"), where `Tab -> itself` and only `Escape` gets you back to
  the "Editor content" container, from where Tab moves on. That is the documented mode: Escape then Tab.
  The `trap` finding is gone because that route exists within the tested keys.
- **The pre-fix trace names the control '<textarea> textbox'**, not "Ace editor": that is Ace's hidden
  input, which is what actually holds focus. The trace also reports `visibleFocus: false` on it (a 3x1 px
  offscreen textarea); Ace draws the caret itself, so that is not evidence about the visible focus ring.
  The case is about Tab, not about the ring.
- **No third-party site was audited.** Both pages are local files; only the pinned library is fetched from
  a CDN. Traces need network access to jsDelivr to reproduce.
