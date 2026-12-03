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

Revised for Codex CHANGES dfb4a45 on #183 (6.3, 6.5): word presence anywhere in the sentence missed "The Patrol runs
nightly; the daytime dashboard is disabled." and rejected "The on-demand Patrol shows the nightly diff." Now each
schedule-word occurrence is classified first. An adverb use (the word ends the clause or is followed by a preposition
or conjunction; "every night", "each night" and "on a schedule" always) describes the sentence's patrol, so it counts
when the sentence has `PATROL_WORD`. An adjective use counts only when, within three words (skipping parentheses,
quotes and other schedule words), its noun phrase reaches `patrol`, `patrols` or `cron` before any other noun followed
by a preposition or the clause end. A counting occurrence is excused only by a qualifier in its own clause (split at
`;`, a spaced dash, and before and/but/while/whereas/although/though). The sentence is reported when any counting
occurrence is unexcused.

### Property 8b: schedule and qualifier are matched to what they describe (6.3, 6.5)
Seeded (`RUNS`), oracle written from Requirement 6 in the test:
- For any patrol word P, adverb schedule word S, clause joiner J (`; `, ` — `, ` and `, `, but `) and qualifier Q,
  "The P runs S J the dashboard is Q." is reported, and "The P runs S (Q)." is not.
- For any adjective schedule word A (nightly, daily, scheduled), patrol word P and non-patrol noun N (diff, summary,
  report, digest, dashboard), "The on-demand P shows the A N." is not reported, and "It runs A keyboard-trap P." is.

Mutants for this revision: M8 clause split removed (qualifier anywhere in the sentence again), M9 adjective rule
removed (every schedule word counts), M10 the spaced-dash split removed, M11 Codex's first probe appended to the
write-up. Each must fail.
Result (2026-12-03 11:30 ET, applied one at a time, `vitest run scripts/__tests__/docs-claims.test.mjs`, restored with
`git checkout`): 4 of 4 killed. M8 fails 2 tests (self-test, 8b), M9 fails 3 (Property 8 on the real docs, self-test, 8b),
M10 fails 2 (self-test, 8b), M11 fails 1 (Property 8). Codex's second probe appended to the write-up passes all 11 tests.
M1-M5 and M7 were re-run on this revision at 11:42 ET: all still fail (M1 4 tests, M2/M3/M4/M5/M7 2 each). M6 (the pre-fix write-up) was not re-run; the self-test keeps that text as a sample.

### Property 8c: a qualifier excuses a claim only when it describes the patrol, the cron or the schedule (6.7)
Revised for Codex CHANGES fa3ab04 on #183: any qualifier word in the clause excused it, so "The Patrol runs nightly,
with a disabled daytime dashboard." passed. `qualifies(clause)` now checks each qualifier occurrence. Forward: the
words after it, skipping determiners, brackets, quotes and schedule words, must reach `patrol`, `patrols`, `cron`,
`schedule` or `run(s)` within five words; another word that ends the phrase (a trailing `.,;:!?`, or a following
preposition) means the qualifier is that word's adjective. Predicate: when the qualifier ends the clause or a linker
follows it, the text after the nearest preceding patrol, cron or schedule word must hold no determiner and no
"with"/"without" (those start another noun phrase, as in "with the dashboard disabled").
Seeded (`RUNS`), oracle from 6.7 written in the test: for any patrol word P, adverb schedule word S, adjective
qualifier Q (paused, disabled, unverified) and non-patrol noun N, "The P runs S, with a Q daytime N." and "The P runs
S, with the N Q." are reported, and "The P runs S, Q by default." and "There are Q nightly P." are not.

Mutants for this revision: M12 the forward rule accepts any following word (Codex's probe passes again), M13 the
determiner/"with" check in the predicate rule removed, M14 Codex's probe appended to the write-up. Each must fail.
Result (2026-12-03 14:12-14:16 ET, one at a time, restored and `git status` clean): M12 fails 2 tests (self-test, 8c),
M13 fails 2 (self-test, 8c), M14 fails 1 (Property 8 on the real write-up), and the old bare-word qualifier rule
fails 2 (self-test, 8c). Re-run of M11: still fails 1. M8 (clause split removed) and M10 (spaced-dash split removed)
first survived: 6.7 alone rejects "the dashboard is Q" in the next clause. Property 8b now also checks "The P runs S J
the P is Q." (a qualifier said of a patrol in another clause, 6.5), and M8 and M10 each fail 1 test (8b).

## Mutation plan
Edit a golden key list copy in the test fixture, change "seven" to "six", reinstate "784 key presses mapped", change "five hooks" to "four", change the agent count; each must fail.
Codex review of #164 added: swap the trap and fixed counts in the Devpost paragraph; add "took 24 seconds" to Devpost; add "≈6.4 s" and "6.4s" next to a golden in README; write `<N>` outside a code span in README. Each must fail.
