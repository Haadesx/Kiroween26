# Monaco Editor traps Tab — reproduced locally, before and after

Monaco Editor is the code editor that powers VS Code. It is embedded in documentation playgrounds,
configuration screens and developer tools all over the web. With its default settings it treats Tab as
"indent", so a keyboard user who tabs into the editor cannot tab out again with any of the keys this audit
presses (Tab, Shift+Tab, Enter, Space, Escape). `before.html` is that default. `after.html` is the same
pinned version with the editor's documented _Tab moves focus_ mode switched on, and the trap finding is gone.

## What the bug is

Monaco captures Tab for indentation. Everything typed inside the editor is fine; the problem is the exit.
Tab inserts a tab character (or spaces), Shift+Tab removes indentation, Escape only closes a widget such as
autocomplete, and no other key in the audit's vocabulary moves focus. A keyboard-only user who does not
already know the editor's own shortcut is stuck: the task's goal sits after the editor and cannot be reached.

The editor does document Tab trapping and an escape: VS Code, built on the same editor, lets you toggle it with
Ctrl+M ("Toggle Tab Key Moves Focus"). In a standalone Monaco page that toggle is an editor _action_, not a
constructor option that works: `tabFocusMode: true` inside `monaco.editor.create()` is ignored, and the action
has to be triggered after creation (see issue #4424 below).

## Who it affects

Anyone who puts a default Monaco editor in a page where the keyboard journey continues after it: docs
playgrounds with form fields below, admin screens, notebook-style tools, "edit this config" pages. The editor is
excellent for the person typing code and invisible to the person trying to leave it. It is also a good example
of why an audit needs behaviour, not markup: the editor is not broken for a screen reader, it is broken for a
keyboard user who only knows the five keys.

## Public sources

| Source                                                                                                                                                                      | Date                          | What it shows                                                                                                                                                                                                                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [VS Code docs — Accessibility, "Tab trapping"](https://code.visualstudio.com/docs/editor/accessibility)                                                                     | accessed 2026-12-03           | First-party documentation of the behaviour and of Ctrl+M. Quote: "By default, pressing Tab within a source code file inserts the Tab character (or spaces depending on your indentation setting) and does not leave the open file." |
| [microsoft/monaco-editor#3088 — "Expose tabFocusMode option so a default can be set"](https://github.com/microsoft/monaco-editor/issues/3088)                               | opened 2022-04-28, still open | Standalone Monaco has no supported way to start with Tab-moves-focus on; the mode "is always initialized as `false` and can only be set via the `toggleTabFocusMode` action".                                                       |
| [microsoft/monaco-editor#4424 — "Setting tabFocusMode on initial monaco.editor.create does not properly set value"](https://github.com/microsoft/monaco-editor/issues/4424) | opened 2024-03-13, still open | Confirms the constructor option is ignored and gives the workaround used in `after.html`: `myEditor.trigger("Test", "editor.action.toggleTabFocusMode", true);` along with "See that you get tab trapping."                         |
| [monaco-editor@0.52.2 on jsDelivr](https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs/loader.js)                                                                      | published version             | The exact code loaded by both pages; MIT licence in the package ([LICENSE](https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/LICENSE)).                                                                                             |

## Exact versions

- `monaco-editor@0.52.2`, loaded from `https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs/loader.js`
  (the AMD loader then loads the rest of the same pinned package). MIT.
- Chromium 1223 (Playwright 1.65.2) from this repository's `pnpm exec playwright install chromium`.
- Node 22, pnpm 10.27.0, `pnpm build` from the repository root.
- Recorded 2026-12-03.

## Reproduce it

The pages are plain static HTML; serve the parent folder and point the CLI at it. Nothing third-party is
automated — only the pinned editor library is downloaded by the browser.

```sh
python3 -m http.server 47381          # run from examples/real-world/
pnpm tabquest explore examples/real-world/monaco-tab-trapping/task.before.json \
  --base http://127.0.0.1:47381 --out examples/real-world/monaco-tab-trapping/before.trace.json
pnpm tabquest explore examples/real-world/monaco-tab-trapping/task.after.json \
  --base http://127.0.0.1:47381 --out examples/real-world/monaco-tab-trapping/after.trace.json
```

The task asks for the text "Terms accepted", which only appears after the "Show the terms" link below the
editor is activated, so the journey has to get past the editor.

## What TabQuest reported before (`before.html`, exit code 1)

```
stats: 1 macro states · 7 nodes · 70 presses · 5708 ms
findings: 2
  trap — Keyboard trap: focus cycles through 1 control(s) ('Editor content' textbox). The tested keys offer no route to page-level focus or the goal. Reverse-ring mismatch: Shift+Tab from 'Editor content' textbox reached 'Editor content' textbox but the Tab ring predicts 'Skip to the notes' link.
  completed — Task completed keyboard-only in 3 key presses.
```

The trap's replay is `Tab`, `Tab` — the fewest presses that get a user from the top of the page into the
ring. The trace shows every key from the editor returning to the editor:

```
Enter -> itself   Escape -> itself   Shift+Tab -> itself   Space -> itself   Tab -> itself
```

The second finding, `completed` in `Shift+Tab`, `Shift+Tab`, `Enter`, is honest about a real loophole: the
explorer also walks backwards, and Shift+Tab from `<body>` wraps to the last control on the page, from where the
goal is reachable. A user who tabs _forward_ into the editor is stuck; a user who tabs backwards from the very
top can go around it. Both facts are in the trace.

## What TabQuest reported after (`after.html`, exit code 0)

```
stats: 1 macro states · 7 nodes · 73 presses · 5702 ms
findings: 1
  completed — Task completed keyboard-only in 3 key presses.
```

No `trap` finding, and the editor now hands focus on in both directions:

```
Tab       -> 'Show the terms' link
Shift+Tab -> 'Skip to the notes' link
```

## Honest limits of this reproduction

- **The fix is configuration, not a version upgrade.** This is Monaco's documented design, not a regression:
  the editor intends to keep Tab, and offers Ctrl+M / the toggle action instead. The case is still real — the
  default is what the majority of embeds use, and the audit's five keys contain no exit — but nobody should
  read it as "Monaco 0.52.2 is broken and 0.52.3 fixes it". Both pages load the same version.
- **Ctrl+M is outside the audit's vocabulary.** TabQuest presses Tab, Shift+Tab, Enter, Space and Escape only.
  A keyboard user who knows Ctrl+M can leave; the audit cannot know that shortcut exists, and says so by
  reporting the trap _within the tested keys_ rather than claiming the editor is unusable.
- **The `completed` finding in the "before" trace is the backwards route**, explained above; the trap finding
  is about the forward ring. Read the two together, not as a contradiction.
- **Monaco draws its own focus cues inside the editor**, and its hidden input textarea has no CSS outline, so
  the trace's `visibleFocus: false` on that node is not evidence of an invisible focus ring. The case is about
  Tab, not about the ring.
- **No third-party site was audited.** Both pages are local files; only the pinned library is fetched from a
  CDN. Traces need network access to jsDelivr to reproduce.
