---
inclusion: fileMatch
fileMatchPattern: 'apps/web/**'
---

# TabQuest web — accessibility steering

<!-- v2: revised by Kiro (G-50, #112). -->

Applies to `apps/web/**`. The web app is both the product and proof of it: it must pass TabQuest's own
audit with zero `trap` and zero `blocked` findings. That run is the `dogfood.yml` workflow (G-31).
Run `tabquest explore` on the dogfood task locally before claiming it. A truncated dogfood trace is
inconclusive, not a pass. The e2e suite (`apps/web/tests/*.pw.ts`, axe in both themes) enforces the
bar below; see `testing.md`.

## The bar

- Contrast ≥ 4.5:1 for text, ≥ 3:1 for large text and UI component boundaries, in the default
  theme **and** high-contrast mode. Check the actual hex values; a colour that looks spooky and
  fails is a bug.
- No meaning carried by colour alone: every trap/loop/blocked/completed state pairs its colour with
  an icon-ish sigil **and** text. The same goes for the wisp, the current step and the active
  finding.
- Keyboard-first: every control is a native `<button>`, `<a href>`, `<select>`, `<input>` or
  `<dialog>` — no `div` with `onClick`, no `tabIndex={0}` on a non-interactive element. Logical
  tab order, a skip link to the main content, visible focus (`:focus-visible` with a painted outline
  or box-shadow that survives both themes).
- `prefers-reduced-motion: reduce` turns the wisp into a static highlight and disables the corridor
  animation; the trace list and findings must still update. Honour it in CSS and skip the timed
  transitions in JS — never make reduced motion mean "no replay".
- Structure: one `<h1>`, sections as `<section aria-labelledby>`, the maze as
  `<svg role="img" aria-labelledby>` with a `<title>` on **every** node, and `aria-describedby`
  pointing at the trace so a screen-reader user hears the equivalent instead of the picture.
- The trace is an ordered list: one `<li>` per step, "Step N: <Key> → focus on '<name>' <role>
  [in dialog '<x>']". The current step carries `aria-current="step"`.
- One polite live region announces the current step and any new finding during replay. Do not
  announce every animation frame; announce on step change.

## Nonvisual equivalence

Every visual state has a text twin reachable without looking: the trace list, the findings panel,
and a plain-text summary of the run ("5 findings: 1 trap, 1 blocked, 1 intentional loop …"). If a
judge closes their eyes, the demo must still make sense.

## Copy rules

- The banner "Bounded keyboard audit — not a WCAG certification" is permanent, in the header, not a
  dismissible toast.
- Findings are written as sentences with the evidence in them ("Focus cycles through 2 controls and
  no key leaves"), using the trace's `explanation`, not a re-worded guess.
- Buttons name their action ("Summon", "Pause", "Step forward", "Export test"), never "Submit" or an
  icon alone.

## Never

- Text baked into an SVG path or an image, when real text would do.
- Autoplaying a replay on load, or moving focus without the user asking.
- Raw hex colours scattered in components: theme tokens live in `src/theme/**`.
