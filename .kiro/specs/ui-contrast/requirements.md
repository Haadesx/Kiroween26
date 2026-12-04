# Requirements Document

## Introduction

TabQuest audits other pages for keyboard accessibility, so its own page has to meet the bar it sets. haunted-ui
Requirement 8.1 says the web app draws text at 4.5:1 or more and large text and UI boundaries at 3:1 or more, in both
themes, with the colour tokens of `apps/web/src/theme/base.css`. On 2026-12-03 a read of the spec against `dev`
(3610a1f) found haunted-ui task 3.2 ("Assert contrast") still open: only axe's text-contrast rule runs
(`apps/web/tests/a11y.pw.ts`). Nothing measures the focus ring or the edge of a control against the colour behind it
(WCAG 1.4.11), and nothing checks the contrast figures written in the header of `base.css`. Computed by hand, the
header's figures hold except one: high contrast's dark amber is 6.56:1 on white, and the comment says 6.4:1. Issue
#186, GOAL item G-82.

Scope: this spec, `apps/web/src/theme/contrast.ts` (test support, not imported by the app), its property test, a token
test, the Playwright walk `apps/web/tests/contrast.pw.ts`, and the one stale figure in a `base.css` comment. The test
files and the comment sit in the web lane and go in their own commits. Out of scope: text contrast inside the page
(axe covers it), colours inside the maze SVG other than the tokens listed in Requirement 2, and pages the app does not
render (the fixtures).

## Glossary

- **Token**: a CSS custom property declared in the `:root` block of `base.css`. The **high-contrast tokens** are the
  `:root` tokens with the `:root[data-theme='high-contrast']` block applied over them.
- **Contrast ratio**: the WCAG 2.x ratio `(L1 + 0.05) / (L2 + 0.05)` of the relative luminances, lighter first.
- **Drawn pair**: a foreground token and a background token that the stylesheets actually draw together, listed in the
  design.
- **Tab stop**: the element that has focus after a press of Tab.
- **Effective background**: the colour behind an element, found by compositing the `background-color` of its
  ancestors (nearest first) down from the first opaque one, over white.

## Requirements

### Requirement 1: The contrast maths is correct

**User Story:** As the team, I want one tested implementation of the WCAG contrast formula, so that every contrast
check rests on the same correct number.

#### Acceptance Criteria

1. THE contrast module SHALL compute the WCAG 2.x relative luminance and contrast ratio. Every ratio SHALL lie in
   [1, 21], be symmetric in its two colours, equal 1 for a colour against itself and 21 for black against white.
2. WHEN one sRGB channel of a colour increases and the others stay fixed, THE relative luminance SHALL not decrease.
3. THE module SHALL parse `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()`, `rgba()` and `transparent`, and SHALL
   return `null` for any other text, so a caller can report a colour it cannot measure instead of guessing.
4. WHEN a colour with alpha `a` is composited over an opaque colour, THE result SHALL be opaque, equal the top colour
   at `a = 1`, equal the bottom colour at `a = 0`, and lie between the two in every channel.

### Requirement 2: Every drawn token pair meets its minimum in both themes

**User Story:** As a judge using either theme, I want every colour pair the page draws to be readable, so that
changing a token cannot quietly break the page.

#### Acceptance Criteria

1. THE token test SHALL read the token values from `base.css` itself, for the default and the high-contrast theme.
2. FOR EACH drawn text pair in the design's table, THE contrast ratio SHALL be at least 4.5:1 in the theme the row
   names.
3. FOR EACH drawn non-text pair (focus ring, control edge, current-tile outline), THE contrast ratio SHALL be at least
   3:1 in the theme the row names.
4. IF a token named in the table is missing from `base.css` or is not a hex colour, THEN THE test SHALL fail, so a
   renamed token cannot pass by being skipped.

### Requirement 3: Focus rings and control edges meet 3:1 where they are drawn

**User Story:** As a keyboard user, I want to see where focus is and where each control ends, in both themes, so that
I can operate the page without a mouse.

#### Acceptance Criteria

1. WHEN the page is walked with Tab from the skip link to the last footer link, in the default theme and again in the
   high-contrast theme, THE focus outline of every Tab stop SHALL have at least 3:1 contrast against its effective
   background. An outline with a non-negative `outline-offset` is measured against the parent's effective
   background, a negative offset against the element's own.
2. WHEN a Tab stop is a `button` or a `select` with a visible border, THE border colour SHALL have at least 3:1
   contrast against the effective background around the control.
3. IF a Tab stop has no outline, or an effective background cannot be measured (an unparseable colour, or a background
   image whose pixels cannot be read), THEN THE walk SHALL fail and name the element, rather than skip it.
4. THE walk SHALL fail unless it starts at the skip link, reaches the footer's "Kiro log" link and visits at least 15
   Tab stops, so a walk that measured nothing cannot pass.
5. WHEN the colour chain behind a focus ring or a control edge reaches a background image (a gradient or a `url()`),
   THE walk SHALL measure the rendered pixels behind it instead: with the outline hidden, every pixel in the outline's
   area (ring) or in a 2 px band just outside the border box (control edge). THE stop SHALL pass only if at least 95%
   of those pixels are at 3:1 or more; the failure message SHALL give the 5th-percentile ratio and the share of pixels
   under 3:1. The 5% allowance is for anti-aliased glyphs and edges of content that the band crosses (on the trial
   merge of #189, light content behind the skip link's ring), not for a background region.
6. WHEN the walk reads pixels, THE screenshot SHALL be settled: identical to one taken 100 ms before it, within 3 s.
   A band that does not settle SHALL fail the stop as not measurable (3.3), so a transient overlay or a fade is never
   measured as the page.

### Requirement 4: The stated figures are true

**User Story:** As a reader of `base.css`, I want the contrast figures in its comments to be the real ones, so that a
reviewer can trust them without recomputing.

#### Acceptance Criteria

1. FOR EACH contrast figure the `base.css` comments state, THE token test SHALL require the comment text to be
   present and the figure to equal the computed ratio rounded to the figure's precision (a whole number or one
   decimal).
2. THE figures checked SHALL be every figure the comments state. After #189 (Night Shift theme) they are: on paper
   ink 15:1, soft ink 7:1, red 6.6:1, violet 7:1 and the ochre focus ring 5.6:1 (stated twice); on the desk, desk (on `--desk-raised`, the lightest end of its gradient)
   ink 14:1, soft desk ink 7.8:1 and the pale amber focus ring 11:1 (stated twice); and the high-contrast dark amber
   6.6:1 on white. (Before #189: ink 15:1, soft ink 7:1, red 5.8:1, violet 6.7:1, ochre ring 5.8:1, `--rule` 2.7:1.)
