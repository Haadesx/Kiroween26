# Design Document

## Overview
One Vitest file, `scripts/__tests__/docs-claims.test.mjs`, reads the goldens, the hook and agent folders, README and
`docs/DEVPOST.md`, extracts claims with small regular expressions and compares. No runtime code changes.

## Helpers
- `words(s)`: converts `one`..`twelve` or digits to a number; returns `undefined` otherwise.
- `golden(name)`: parses `traces/golden/<name>.trace.json`.
- `claimsAbout(text, regex)`: returns every match with its line number, so messages can quote the line.

## Properties
### Property 1: key list and count of the demo replay (1.1)
The README sentence `golden recording is <N> presses — \`k1\`, ...` yields keys equal to the cursed golden steps.
### Property 2: trap witness (1.2)
`N-key replay (\`k1\`, \`k2\`)` in README equals `findings[kind=trap].replay`.
### Property 3: completed in N keys (1.3, 1.4)
README: per-line routing, a line with `?fixed=1`, `-fixed` or "fixed page" uses the fixed golden; a line with Haunted uses the haunted golden. Devpost: `paragraphClaims` finds each "N-key replay" with the paragraph text before it, and `replayTarget` picks the trap golden or the fixed golden from the nearer of "trap" and "fixed"/"completes" in that text. The number being checked is never used to choose the golden, and both kinds of claim must be present.
### Property 4: no run-specific numbers (2.1, 2.2)
Patterns: `/\d+ key presses mapped/`, `/\d+ rows/`, `/\d+ commits declare/`, and `durationClaims` (any whole or decimal number followed by ms, s, sec, seconds, minutes, hyphenated or not) on README lines citing a golden and on every Devpost line. The exploration bound read from `types.ts` is exempt only in context (2.3): the match's sentence (text back to the last `. `, `! `, `? ` or blank line, plus a few characters after the match) must contain a bound word (bound, bounded, budget, timeout, timeoutMs, limit, per task), and the text before the number in that sentence must contain no measured-run word (took, ran, finished, completed, lasted, elapsed, in, after). The UI label "For judges: 60-second tour" (checked to exist in `JudgesTour.tsx`) are exempt.
### Property 5: file counts (3.1, 3.2)
Hooks are counted by `hooks.length` over `.kiro/hooks/*.json`; agents by `.kiro/agents/*.json`.
### Property 6: the extractors work (self-test)
Each regex is run on a known-good and a known-bad sample string, so a regex that silently matches nothing fails the suite (a claim test that finds zero claims must not pass).

### Property 7: README placeholders render (5.1)
`strippedTags` removes fenced blocks and inline code spans (which may wrap over lines), then lists tag-like text that is neither an autolink nor a known HTML element. It must be empty.

### Property 8: the Patrol schedule is never claimed unqualified (6.1-6.4)
`scheduleClaims(text)` splits `text` into sentences (6.2: `[.!?]` + whitespace, blank lines, a newline before a list
marker, and `|`), keeps each sentence that matches both `PATROL_WORD` (`patrols?`, `cron`) and `SCHEDULE_WORD`
(nightly, scheduled, every/each night, daily, on a schedule), and drops it when it also matches `QUALIFIER` (paused,
disabled, not/never verified, unverified, did not verify, by hand, off by default). Each kept sentence is reported with
its file and 1-based line. Over README, DEVPOST and KIRO_WRITEUP the result must be empty. The self-test (Property 6)
runs it on samples: the dev line 16 text is reported, the same claim with "(the cron ships paused)" in the same cell is
not, a qualifier in the next table cell or the next bullet does not excuse the claim, and "the nightly diff" alone is
not a claim.

## Mutation plan
Edit a golden key list copy in the test fixture, change "seven" to "six", reinstate "784 key presses mapped", change "five hooks" to "four", change the agent count; each must fail.
Codex review of #164 added: swap the trap and fixed counts in the Devpost paragraph; add "took 24 seconds" to Devpost; add "≈6.4 s" and "6.4s" next to a golden in README; write `<N>` outside a code span in README. Each must fail.
