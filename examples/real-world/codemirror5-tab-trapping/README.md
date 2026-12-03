# CodeMirror 5 traps Tab — reproduced locally, before and after

CodeMirror 5 is the editor that still sits inside a lot of documentation sites, SQL consoles, JSON/config
editors and "try it" boxes. Its default keymap gives Tab to the document: Tab indents, Shift+Tab un-indents, and
neither moves focus out. Keyboard users who Tab into the editor therefore cannot Tab out with any of the keys this
audit presses. `before.html` is the stock editor. `after.html` is the same pinned version with CodeMirror's own
documented `extraKeys` hook replacing both Tab bindings, and the trap finding is gone.

## What the bug is

The default keymap is explicit (`lib/codemirror.js`, `keyMap.basic`):

```js
"Tab": "defaultTab", "Shift-Tab": "indentAuto",
```

`defaultTab` inserts a tab (or indents the selection), `indentAuto` re-indents the line. Enter starts a new line,
Escape collapses a selection, Space types a space. CodeMirror 5 ships no Tab-moves-focus keymap and no built-in
way to leave the editor from the keyboard other than the browser's own focus-moving shortcuts, which a
tab-first user does not reach. The editor does document the way out for site authors: `extraKeys` lets a page
replace any key binding, and the manual's worked example is a Tab binding.

## Who it affects

Sites that embed CodeMirror 5 in a longer keyboard journey: a JSON field in an admin form, a SQL box above a
"Run" button, a docs page whose search box comes after the demo. The editor treats the Tab key as part of the
text, which is right when you are writing code and wrong when you are trying to leave. It is the same class of
failure as a modal that does not let Escape out, except nobody can see it by looking.

## Public sources

| Source                                                                                                                          | Date                     | What it shows                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [CodeMirror 5 manual — `extraKeys`](https://codemirror.net/5/doc/manual.html#option_extraKeys)                                  | accessed 2026-12-03      | Tab is captured by the editor and can be rebound by the page. Quote: "Common example: map the Tab key to insert spaces instead of a tab character."                       |
| [CodeMirror 5 manual — default commands](https://codemirror.net/5/doc/manual.html#command_defaultTab)                           | accessed 2026-12-03      | `defaultTab` is documented with the keybinding "Tab"; [`indentAuto`](https://codemirror.net/5/doc/manual.html#command_indentAuto) with "Shift-Tab".                       |
| [`codemirror@5.65.21` release artifact, `lib/codemirror.js`](https://cdn.jsdelivr.net/npm/codemirror@5.65.21/lib/codemirror.js) | published 2026-02-07     | The pinned source of the behaviour above: the default keymap containing `"Tab": "defaultTab", "Shift-Tab": "indentAuto"` and the `defaultTab` command that inserts a tab. |
| [npm registry — `codemirror`](https://registry.npmjs.org/codemirror)                                                            | metadata read 2026-12-03 | `version5` dist-tag is `5.65.21`, so the 5.x line is still the current release of that major version.                                                                     |
| [CodeMirror 5.65.21 LICENSE](https://github.com/codemirror/codemirror5/blob/5.65.21/LICENSE)                                    | tag 5.65.21              | MIT.                                                                                                                                                                      |

## Exact versions

- `codemirror@5.65.21` from `https://cdn.jsdelivr.net/npm/codemirror@5.65.21/lib/codemirror.js` and
  `.../lib/codemirror.css`. MIT.
- Chromium 1223 (Playwright 1.65.2), Node 22, pnpm 10.27.0.
- Recorded 2026-12-03.

## Reproduce it

```sh
python3 -m http.server 47381          # run from examples/real-world/
pnpm tabquest explore examples/real-world/codemirror5-tab-trapping/task.before.json \
  --base http://127.0.0.1:47381 --out examples/real-world/codemirror5-tab-trapping/before.trace.json
pnpm tabquest explore examples/real-world/codemirror5-tab-trapping/task.after.json \
  --base http://127.0.0.1:47381 --out examples/real-world/codemirror5-tab-trapping/after.trace.json
```

The task asks for the text "Terms accepted", revealed only when the "Show the terms" link below the editor is
activated — so the journey has to get past the editor. Nothing third-party is automated; only the pinned
library is fetched from a CDN by the browser.

## What TabQuest reported before (`before.html`, exit code 1)

```
stats: 1 macro states · 8 nodes · 86 presses · 3920 ms
findings: 2
  trap — Keyboard trap: focus cycles through 1 control(s) ('textarea' textbox). The tested keys offer no route to page-level focus or the goal. Reverse-ring mismatch: Shift+Tab from <textarea> textbox reached <textarea> textbox but the Tab ring predicts 'Skip to the notes' link.
  completed — Task completed keyboard-only in 3 key presses.
```

The trap replay is `Tab`, `Tab` (into the editor and then nowhere). Every tested key from the editor returns to
the editor: `Enter -> itself`, `Escape -> itself`, `Shift+Tab -> itself`, `Space -> itself`, `Tab -> itself`.

As in the Monaco case, the `completed` finding in the same trace is the backwards route (`Shift+Tab`,
`Shift+Tab`, `Enter`, wrapping from `<body>` to the last control). A forward-tabbing user is stuck; a user who
tabs backwards from the top can go around. The trace records both.

## What TabQuest reported after (`after.html`, exit code 0)

```
stats: 1 macro states · 8 nodes · 88 presses · 3950 ms
findings: 1
  completed — Task completed keyboard-only in 3 key presses.
```

No trap finding. The editor now hands focus both ways — `Tab -> 'Show the terms' link`,
`Shift+Tab -> 'Skip to the notes' link` — because `after.html` replaces both bindings through the documented
`extraKeys` option:

```js
extraKeys: {
  Tab: function (cm) { moveFocus(cm, 1); },
  'Shift-Tab': function (cm) { moveFocus(cm, -1); },
}
```

## Honest limits of this reproduction

- **Upstream never fixed this; the case is about the documented default and the documented remedy.** CodeMirror
  5 has no Tab-moves-focus mode and no release that added one. `after.html` is the fix a site author is expected
  to write with `extraKeys`, not a library upgrade. Both pages load `5.65.21`.
- **Both directions have to be replaced.** Fixing Tab alone leaves Shift+Tab on `indentAuto`, so a user tabbing
  backwards is still stuck; `after.html` replaces both, which is why the after trace has no trap at all.
- **CodeMirror 6 is a different editor.** This page says nothing about CodeMirror 6; the case is pinned to the
  5.x line.
- **The `completed` finding in the "before" trace is the backwards route**; the trap finding is the forward ring.
- **The editor's hidden textarea has no CSS outline** (`visibleFocus: false` in both traces); that is not the
  subject of this case, and CodeMirror paints its own cursor/selection inside the editor.
- **No third-party site was audited.** Both pages are local; reproducing the traces needs jsDelivr access.
