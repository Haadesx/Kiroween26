# Requirements Document

## Introduction

The README and the Devpost draft state facts that a judge can check against the repository. On
2026-12-03 an audit against `traces/golden/*` on `dev` (5bc13de) found them stale. README says the app prints
"784 key presses mapped"; the bundled golden has 840 (the app prints `trace.stats.presses`). README says the fixed
page takes "about 56 s" and Haunted Settings "about 5 s"; the goldens say 68 s and 6.4 s. The Devpost draft says
"five hooks" (there are 7 hooks in 6 files), "51 rows" and "54 commits" (the log and history have grown). The goldens
are re-recorded on every push to `dev`, so any run-specific number in prose goes stale again. Product steering says
every number comes from the trace. Issue #162, GOAL item G-69.

Scope: `scripts/__tests__/docs-claims.test.mjs`, this spec, and the text fixes in `README.md` and `docs/DEVPOST.md`.
The README fix goes in its own commit so `hades-claude-orch` (README owner) can drop it; the test then fails on
purpose. Out of scope: marketing claims that are not facts about the repo, and the video script timings.

## Glossary

- **Golden**: a file in `traces/golden/`.
- **Stable claim**: a fact that a re-recording does not change: key lists, step counts, finding kinds, counts of files in the repo.
- **Run-specific number**: a number that changes with every recording or every commit: presses, milliseconds, seconds, log rows, commit counts.

## Requirements

### Requirement 1: Stable claims equal the goldens

**User Story:** As a judge, I want the keys and counts in the README to match the recorded trace, so that I can trust the walkthrough.

#### Acceptance Criteria

1. THE README's "golden recording is N presses" sentence SHALL give the key list of the Cursed Checkout golden steps, in order, and N SHALL equal their number (digits or an English number word).
2. THE README's "N-key replay (`K1`, `K2`)" for the trap SHALL equal the `replay` of the golden's `trap` finding.
3. EVERY "completed in N keys" in the README SHALL equal the step count of the golden for the fixture named on that line (`?fixed=1` or the fixed task: the fixed golden; Haunted Settings: the haunted golden).
4. EVERY "N-key replay" in the Devpost draft SHALL equal the golden for the fixture its own sentence is about (the trap replay, or the fixed page's step count), chosen from the words before the claim and never from the number itself. The draft SHALL make one claim of each kind.

### Requirement 2: Run-specific numbers are not hard-coded in prose

**User Story:** As a maintainer, I want prose to point at the trace instead of copying a number from it, so that a CI re-recording cannot make the docs false.

#### Acceptance Criteria

1. THE README SHALL NOT contain "N key presses mapped" with a digit N, and SHALL NOT state any duration (whole or decimal, in ms, s, sec, seconds, minutes, with or without "about" or "≈", hyphenated or not) on a line that cites a golden trace.
2. THE Devpost draft SHALL NOT contain "N rows" or "N commits declare", and SHALL NOT state any duration in the forms of 2.1.
3. THE exploration time bound (`DEFAULT_BOUNDS.timeoutMs`, read from `types.ts`) is exempt only where its sentence describes the bound or budget itself: a bound word ("bounded", "bound", "budget", "timeout", "timeoutMs", "limit", "per task") sits in the same sentence, and no word for a measured run ("took", "ran", "finished", "completed", "lasted", "elapsed", "in", "after") comes before the number in that sentence. A 90-second duration anywhere else, such as "an audit that took 90 seconds", is a run-specific duration and fails 2.1/2.2.
4. A UI label that exists in the app source ("For judges: 60-second tour") is a constant of the product and is exempt.

### Requirement 3: Counts of repository files are right

**Acceptance Criteria**

1. EVERY "N hooks" in the Devpost draft SHALL equal the number of hooks defined in `.kiro/hooks/*.json`.
2. EVERY "N custom agents" SHALL equal the number of files in `.kiro/agents/`.

### Requirement 4: Failures explain themselves

1. WHEN a claim does not match, THE test message SHALL name the file, the claim text and the value from the repo.

### Requirement 5: The README renders as written

1. TEXT outside code spans and fenced blocks in the README SHALL NOT contain a tag-like `<name ...>` that GitHub would strip as HTML (autolinks and common HTML elements are exempt). Placeholders such as `<date>` go in code spans.

### Requirement 6: No unverified schedule for the Patrol Crew app

Added for G-80 (issue #182). The TabQuest Patrol Crew app ships its `nightly-patrol` cron with `"enabled": false`
(tabquest-patrol `app.json`, main 4af0e57), and no scheduled run has been verified; patrols so far were started by
hand. On dev 566e3d1, `docs/KIRO_WRITEUP.md` line 16 said "nightly keyboard-trap patrols" with no qualifier, while
its own line 146 says no scheduled patrol was verified. The test written for this requirement also found line 136\n("patrols a watch-list of sites for keyboard traps every night"), which the first manual search for "nightly" missed.

**User Story:** As a judge, I want the docs to describe the Patrol schedule as it ships, so that I do not expect runs that do not happen.

#### Acceptance Criteria

1. EVERY sentence in `README.md`, `docs/DEVPOST.md` and `docs/KIRO_WRITEUP.md` that names a patrol or the cron ("patrol", "patrols", "cron") together with a schedule word ("nightly", "scheduled", "every night", "each night", "daily", "on a schedule") SHALL also contain a qualifier that says the schedule is off or unverified ("paused", "disabled", "not verified", "unverified", "did not verify", "never verified", "by hand", "off by default").
2. A sentence ends at `.`, `!` or `?` followed by whitespace, at a blank line, at a new list item and at a Markdown table cell border (`|`), so a qualifier in another table cell or another bullet does not excuse a claim.
3. A schedule word that describes something other than a patrol or the cron (for example "the nightly diff" of findings) is out of scope. A schedule word describes a patrol or the cron WHEN it is used as an adverb (it ends the clause or is followed by a preposition or conjunction: "runs nightly", "run daily at 03:00", "every night", "on a schedule") in a sentence that names a patrol or the cron, OR WHEN it is used as an adjective and the noun phrase it starts ends in "patrol", "patrols" or "cron" within three words ("nightly patrols", "nightly keyboard-trap patrols", "a scheduled (nightly) patrol"). An adjective whose noun phrase ends in another noun ("the nightly diff", "a nightly summary of patrols") describes that noun.
4. WHEN a claim is unqualified, THE test message SHALL name the file, the line and the sentence (Requirement 4.1).
5. The qualifier SHALL be in the same clause as the schedule word it excuses. A clause ends at a sentence border (6.2), at `;`, at a spaced dash (` — `, ` – `, ` -- `) and before "and", "but", "while", "whereas", "although" or "though". So "The Patrol runs nightly; the daytime dashboard is disabled." is a claim: "disabled" describes the dashboard.
6. Known limit: "run" is not a patrol noun, because the write-up's accurate "no scheduled run verified" has no qualifier word. So "the Patrol has a nightly run" is not reported.
7. A qualifier SHALL excuse a claim only WHEN it describes a patrol, the cron or the schedule (Codex review of #183, fa3ab04: "The Patrol runs nightly, with a disabled daytime dashboard." was accepted). A qualifier describes them WHEN either (a) the words after it, skipping determiners ("the", "a", "an", "its", "their", "our", "your", "this", "these", "those"), parentheses, quotes and schedule words, reach "patrol", "patrols", "cron", "schedule", "run" or "runs" within five words before any other word that ends the phrase ("did not verify a scheduled (nightly) patrol", "unverified nightly patrols"), or (b) it ends the clause or a preposition or conjunction follows it, and the text between the nearest preceding patrol word, schedule word or "schedule" in the same clause and the qualifier has no determiner and no "with" or "without" ("the cron ships paused", "runs nightly (paused)", "a nightly cron that ships paused and silent"). A qualifier used as an adjective of another noun ("with a disabled daytime dashboard") or said of another noun ("with the dashboard disabled") describes that noun and excuses nothing.
8. Known limit of 6.7: a qualifier placed before every patrol and schedule word of its clause ("Paused by default, the Patrol runs nightly.") is reported. That is a false alarm, not a missed claim; reword the sentence so the qualifier follows the patrol or the cron.
