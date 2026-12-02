---
name: keyboard-trap-audit
description: Walk a page keyboard-only through the Playwright MCP, log every focus position, and classify what you find as trap, intentional loop, blocked or focus lost.
---

# Keyboard trap audit

A bounded keyboard audit of one task on one page. It is evidence of what happened under these keystrokes. It is not WCAG certification.

## Step 1: Define the task

Write one sentence the audit can finish on, for example "reach the text 'Order placed'". Without a goal you cannot tell BLOCKED from "did not look far enough".

## Step 2: Walk with keys only

Allowed keys: `Tab`, `Shift+Tab`, `Enter`, `Space`, `Escape`. Use the Playwright MCP `browser_navigate` once to load the page, then `browser_press_key` and `browser_snapshot`.

Rules:

- One key press at a time. Snapshot after every press.
- Never click, hover, type into fields with the mouse, resize, or use `browser_evaluate` / `browser_run_code_unsafe`. Injected JS and synthetic events do not move real focus and invalidate the audit.
- Typing text into a focused field is allowed only when the task needs it, via `browser_type` on the already-focused element.
- Do not reload to "unstick" the page. A reload hides the finding.

After each press, add one row to a log:

| # | Key | Focused element (role / name) | Container (page or dialog name) | URL | Note |
|---|-----|-------------------------------|---------------------------------|-----|------|

The focused element is the one marked `[active]` in the snapshot. If none is, record `body`.

## Step 3: Map the loop

When a Tab press returns to an element already in the log within the same container, you have found a ring. Write the ring down in order. Then try to leave it, in this order, one press each:

1. `Escape`
2. `Shift+Tab` once around the ring, looking for a close control
3. Tab to a close control if the ring contains one, then `Enter` or `Space`
4. `Enter` / `Space` on any control that looks like a way out (Cancel, Close, Back)

Record the result of every attempt, including the ones that did nothing.

## Step 4: Classify

| Verdict | Meaning | Evidence you need |
|---------|---------|-------------------|
| **TRAP** | Focus loops and no allowed key leaves it | The ring, plus every exit attempt with its result |
| **INTENTIONAL LOOP** | Focus loops inside a modal, but `Escape` or a keyboard-operable close control leaves it | The key or control that left, and where focus went |
| **BLOCKED** | No loop, but the goal is unreachable by keys | The last reachable position and the control that was needed but had no tab stop or did nothing |
| **FOCUS LOST** | A press moved focus to `body` or to a removed element, and the next Tab restarts from the top | The press that dropped focus and the element that held it before |
| **COMPLETED** | The goal text or URL appeared | The press that finished it |

An intentional loop is never a trap. A modal that keeps Tab inside is correct behaviour when Escape or a Close button gets you out. Check for that exit before using the word trap.

## Step 5: Stop rules

Stop as soon as one of these holds:

- The goal is reached (COMPLETED).
- A ring is confirmed and all four exit attempts in Step 3 have been tried.
- 80 Tab presses without a new focus position or a state change.
- 40 distinct page states (a modal opening or closing is a new state).
- 25 nested state changes deep.
- The page navigated away from the origin under test.

If you stop on a bound, say so. "No trap found within the bound" is the strongest claim available; never say the page has none.

## Step 6: Report

Use this shape:

```
# Keyboard audit: <page> / task: <goal>
Method: Playwright MCP, keys only (Tab, Shift+Tab, Enter, Space, Escape). Bounded audit, not WCAG certification.

## Result
<TRAP | INTENTIONAL LOOP | BLOCKED | FOCUS LOST | COMPLETED> at step <n>

## Evidence
<the log table, trimmed to the rows that matter>

## Ring (if any)
A -> B -> A

## Exit attempts
| Key / control | Result |

## Shortest reproduction
Tab Tab Tab Enter Escape   (from a fresh page load)

## Suggested fix
<one or two sentences; use the keyboard-trap-fix skill>
```

Every number in the report (step, press count, ring size) must come from your log.

## Wording

- Say "Haunted: no keyboard exit was found" or "a focus loop isn't a trap if you can leave". A finding is evidence, not an accusation.
- Say "bounded keyboard audit". Never say "WCAG compliant", "accessible", "passes WCAG", or "full audit".
- Name what you did not cover: screen-reader behaviour, other browsers, iframes, and pages you did not visit.
- A trap relates to WCAG 2.1.2 (No Keyboard Trap); you may cite it as the criterion at issue, not as a pass or fail verdict.
