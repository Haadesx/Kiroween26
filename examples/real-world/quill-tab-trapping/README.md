# Quill keeps the Tab key — TabQuest's verdict does not change (honest negative)

Quill is the rich-text editor behind a lot of comment boxes, article editors and form builders. This case
audits it before and after the keyboard-binding override its own documentation describes. **TabQuest
reports the same findings on both pages**, so this folder is a negative result, recorded on purpose: the
editor really does keep Tab (a keyboard user cannot tab forward out of it), and TabQuest's `trap` finding
does not fire on it even though the before/after traces show the difference.

## What the bug is

With default settings, pressing Tab while focus is inside Quill's editable area does not move focus: it
stays inside the editor. The trace shows the editor's `Tab` edge returning to the editor itself, press
after press. A user who is tabbing forward through the page reaches the editor and stops there; the goal
link sits after it.

Two public reports describe exactly this, both still open:
[slab/quill#3952 — "Accessibility issue with tab key"](https://github.com/slab/quill/issues/3952)
("the editor adds a /t and the user is stuck in the editor") and
[slab/quill#4740 — "Improper Tab Key Behavior Inside the Editor"](https://github.com/slab/quill/issues/4740)
("Users cannot tab out of the editor using the keyboard"). Those reports are evidence that the bug exists;
they are not evidence about the verdicts below — those come from the two traces in this folder.

## The documented fix, and what it changed

Quill's keyboard module documentation (<https://quilljs.com/docs/modules/keyboard>) shows bindings as the
way to change what a key does, uses `{ key: 'Tab' }` as its example, and says: "Since Quill's default
handlers are added at initialization, the only way to prevent them is to add yours in the configuration."
`after.html` therefore passes a `Tab` binding in the constructor's `modules.keyboard.bindings`.

The trace confirms the fix took effect, and the findings do not change:

| | `Tab` from the editor's editable area | findings reported |
|---|---|---|
| `before.html` | back to the editor itself | `completed`, `focus-lost` |
| `after.html` | `'Show the terms'` link | `completed`, `focus-lost` |

## Who it affects

Anyone embedding Quill in a page whose keyboard journey continues after the editor — the common case, a
form with fields, a save button or a next step below the comment box. It is invisible in markup: the
editable area has the right role and the toolbar is announced properly; only pressing Tab shows it.

## Exact versions and licence

- `quill@2.0.3`, loaded from `https://cdn.jsdelivr.net/npm/quill@2.0.3/dist/quill.js` (plus
  `quill.snow.css` from the same pinned package). Licence: BSD-3-Clause.
- Chromium 1223 (Playwright 1.65.2) from this repository's `pnpm exec playwright install chromium`.
- Node 22, pnpm 10.27.0, `pnpm build` from the repository root.
- Recorded 2026-12-03.

## Reproduce it

```sh
python3 -m http.server 47391          # run from examples/real-world/
pnpm tabquest explore examples/real-world/quill-tab-trapping/task.before.json \
  --base http://127.0.0.1:47391 --out examples/real-world/quill-tab-trapping/before.trace.json
pnpm tabquest explore examples/real-world/quill-tab-trapping/task.after.json \
  --base http://127.0.0.1:47391 --out examples/real-world/quill-tab-trapping/after.trace.json
```

Both pages load the same version with the default `snow` theme (which brings Quill's default toolbar). The
task asks for the text "Terms accepted", which only appears when the "Show the terms" link below the
editor is activated.

## What TabQuest reported before (`before.html`, exit code 0)

```
stats: 2 macro states · 32 nodes · 675 presses · 15494 ms
findings: 2
  completed — Task completed keyboard-only in 3 key presses.
  focus-lost — Focus fell back to the page body after the page changed.
```

## What TabQuest reported after (`after.html`, exit code 0)

```
stats: 2 macro states · 32 nodes · 681 presses · 15714 ms
findings: 2
  completed — Task completed keyboard-only in 3 key presses.
  focus-lost — Focus fell back to the page body after the page changed.
```

Same kinds, same counts, same replays: `completed` in `Shift+Tab`, `Shift+Tab`, `Enter`, and `focus-lost`
in `Tab`, `Tab`, `Enter`, `Shift+Tab`, `Shift+Tab`, `Shift+Tab`, `Enter`.

## Why this is a negative result, stated plainly

- **No `trap` finding on either page.** The before trace's editor node is `div` "Release notes for 2.0.3:
  the editor keep…" and its edges are `Enter -> itself`, `Escape -> itself`, `Space -> itself`,
  `Tab -> itself`, **`Shift+Tab -> 'clean'`** (a button in the same editor's toolbar). So the tested keys
  do reach other controls, backwards, inside the widget. A user who tabs *forward* into the editor and
  then presses Tab is stuck, but TabQuest did not classify that as a trap; it classified the same node's
  backwards route as part of the ordinary ring. The same editor node in the after trace differs in one
  edge only — `Tab -> 'Show the terms'` link — and the findings are identical.
- **`completed` here is the backwards route**, `Shift+Tab`, `Shift+Tab`, `Enter`, exactly as in the
  Monaco case: Shift+Tab from `<body>` wraps to the last control on the page. It does not mean a
  forward-tabbing user reaches the goal.
- **`focus-lost` is about the goal widget, not the editor.** Activating "Show the terms" changes the URL
  fragment, which reveals the `:target` paragraph, and focus falls back to `<body>`. The same finding
  appears, with the same replay, on both pages, so it does not distinguish them.
- **What this case does establish:** TabQuest's `trap` finding did not reproduce a publicly reported,
  real Tab dead end in Quill 2.0.3 in this page shape, while it did reproduce the same shape in Ace and
  Monaco. That is a known limit of the audit worth stating, not a claim about Quill's accessibility as a
  whole.
- **No third-party site was audited.** Both pages are local files; only the pinned library is fetched from
  a CDN. Traces need network access to jsDelivr to reproduce.
