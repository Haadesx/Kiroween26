# G-51 — provenance-auditor custom agent: first real run

Command used for this run (superseded, see "How to run it now" below): `kiro-cli chat --v3 --no-interactive --trust-workspace --agent provenance-auditor --model claude-haiku-5.5 --trust-tools=read,shell "Audit KIRO_LOG provenance"` on 2026-12-02 12:11 ET, branch kiro/provenance-agent at d679a4f (dev). The agent config at that point had no `permissions` block and an earlier prompt. Raw final report, ANSI codes stripped, unchanged:

The script exited 0 with 0 failures and 129 warnings. Next I'll check each unique SHA from the 16 rows with the read-only git commands.
**Exit code:** 0 (`node scripts/check-provenance.mjs --verbose`). The script printed no FAIL lines and these 129 WARN lines:

```
WARN  2dfe5f3: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/maze-legib
WARN  423eafd: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/human-acti
WARN  7359159: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/maze-legib
WARN  2547c78: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/human-acti
WARN  cc226ee: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into kiro/action
WARN  a95de20: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into kiro/hooks-po
WARN  419a50b: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/readme-fin
WARN  cfecd3c: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/wp6-golden
WARN  00d57ff: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/readme-fin
WARN  003fc99: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into kiro/power
WARN  77301c3: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into kiro/backward
WARN  1c283e2: missing Goal, Agent, Built-With — Merge branch 'dev' of https://github.com/Haadesx/Kiroween26 
WARN  c4a7374: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into kiro/backward
WARN  a9dec3c: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into kiro/backward
WARN  26c0f17: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/human-acti
WARN  29a37dd: missing Goal, Agent, Built-With — Merge branch 'dev' of https://github.com/Haadesx/Kiroween26 
WARN  7a43b9a: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/kiro-extra
WARN  bc1ed7a: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/human-acti
WARN  960e264: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/kiro-extra
WARN  35eaa1a: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  590ab98: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  2c09f54: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/kiro-extra
WARN  349d216: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  c037c11: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  f45aef8: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  fb61bb5: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/provenance
WARN  139b7a9: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/wp7-scale
WARN  cd05675: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  31615d8: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  e4bd556: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/a11y-at6
WARN  815925f: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  6fee1d8: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  1653141: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  0988f9b: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  c3caffc: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  1f2df02: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/wp5-cli
WARN  1c2908e: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  fd64c0e: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  bfad51a: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/wp9-docs
WARN  d9ae7f5: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/wp5-cli
WARN  ca0ba17: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  a5c620e: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/kiro-extra
WARN  6981282: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  4482c42: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  a483fc8: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/explorer-a
WARN  77b8ba2: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/wp5-cli
WARN  17fe6e2: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  96b8aa8: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  284e134: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  1452660: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/kiro-extra
WARN  95f11f5: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/wp5-cli
WARN  98af410: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  f769ec4: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  5d27966: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  ceb408d: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  fbf29fd: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  b449fe1: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  1252ba2: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  7d672d0: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/kiro-extra
WARN  cd399ef: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/wp5-cli
WARN  823f04a: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  0e95a72: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  115e9aa: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  8938b72: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  08e726a: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  862d0ce: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/kiro-extra
WARN  b996ba5: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  b9693c3: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into codex/g20-pro
WARN  d331bd7: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  0c8df78: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  681cbbf: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  0b96de0: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/kiro-extra
WARN  04f84d3: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/wp5-cli
WARN  ebcf270: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  81c7473: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  6f2a0e7: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/kiro-extra
WARN  e8bf184: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  1b79327: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  8d7fd4c: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/wp5-cli
WARN  bd9a1cb: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/kiro-extra
WARN  c436ec9: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/core
WARN  5a67f93: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  d2ccdcc: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  8fec428: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/wp/wp5-cli' into claude
WARN  b1a0810: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/wp/wp7-maze' into claud
WARN  a612ffe: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/wp/wp6-ui-shell' into c
WARN  ba8d89b: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/wp/core' into claude/p2
WARN  25cae8d: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/wp/kiro-specs' into cla
WARN  b8452ad: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/wp/wp2-recorder' into c
WARN  79f9c1d: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/wp/wp1t-fixture-tests' 
WARN  7c68298: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/wp/wp1-fixtures' into c
WARN  8009805: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  7c00293: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  4e61479: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/core
WARN  2163271: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/wp5-cli
WARN  96b5585: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  0be7b46: missing Goal, Agent, Built-With — chore: dedupe explorer index header
WARN  77f0bdd: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/codex/explorer' into cl
WARN  51e0098: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/wp/wp5-cli' into claude
WARN  0ac68dc: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/wp/a11y-audit' into cla
WARN  ce8dd49: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/wp/wp7-maze' into claud
WARN  1c050d1: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/wp/wp6-ui-shell' into c
WARN  0e78586: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/wp/core' into claude/p1
WARN  fd80f16: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/wp/kiro-specs' into cla
WARN  34737c1: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/wp/wp2-recorder' into c
WARN  126e087: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/wp/wp1t-fixture-tests' 
WARN  9017dcb: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/wp/wp1-fixtures' into c
WARN  e7f321a: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/kiro-specs
WARN  74f2a51: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  df25fab: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  b6bf8f1: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  53ed095: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  8678189: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  220155a: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  f954d17: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  cd340e0: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  b078b86: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  c45d781: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  758843d: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  f0d91a8: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  b7b4c65: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  a66d1af: missing Goal, Agent, Built-With — Merge remote-tracking branch 'origin/dev' into wp/wp8-ci
WARN  62df116: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  6580b79: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  df0b801: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  3a2bf0a: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  d37a5e2: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  f8e63ef: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
WARN  ba13c0f: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)
```

None of the 14 SHAs cited in KIRO_LOG appears in the WARN list except 35eaa1a (two rows).

**Audit of KIRO_LOG rows (16 rows, 14 distinct SHAs)**

Every SHA resolves to a commit, is an ancestor of HEAD, and parses at least one `kiro-*` trailer. Under rule 3, though, no row is OK, because all 14 commits have a `Co-Authored-By` line after `Built-With`. The parsed trailer check disagrees with that rule for 13 of the 14 commits, so the table below shows both facts.

| Row | Short SHA | Status | Problem and exact fix |
|---|---|---|---|
| 1 | 590ed99 | PROBLEM (rule 3) | Git parses `kiro-cli, kiro-mcp`. `Co-Authored-By` follows `Built-With` in the final paragraph, so "nothing after them" fails. Fix (human decision): the author moves `Co-Authored-By` above the three trailers on an unpushed branch or with team agreement. Git reads the trailer already, so this is a rule-compliance fix, not a lost trailer. |
| 2 | 35eaa1a | PROBLEM (not in git) | Git parses no `Built-With` value: a blank line splits the block, so `Built-With` sits in a paragraph above `Co-Authored-By`. The script also warns on this commit. Fix: the author removes the blank line so the three trailers are the last paragraph, on an unpushed branch or with team agreement. |
| 3 | 35eaa1a | PROBLEM (not in git) | Same commit as row 2. Same fix. |
| 4 | 3c2f5e8 | PROBLEM (rule 3) | Git parses `kiro-spec, kiro-pbt`. `Co-Authored-By` follows the block. Fix: same as row 1. |
| 5 | ec57033 | PROBLEM (rule 3) | Git parses `kiro-spec, kiro-pbt`. `Co-Authored-By` follows the block. Fix: same as row 1. |
| 6 | f43894a | PROBLEM (rule 3) | Git parses `kiro-spec, kiro-pbt`. `Co-Authored-By` follows the block. Fix: same as row 1. |
| 7 | daa19f2 | PROBLEM (rule 3) | Git parses `kiro-cli`. `Co-Authored-By` follows the block. Fix: same as row 1. |
| 8 | daa19f2 | PROBLEM (rule 3) | Same commit as row 7. Same fix. |
| 9 | 01b9621 | PROBLEM (rule 3) | Git parses `kiro-cli, kiro-mcp`. `Co-Authored-By` follows the block. Fix: same as row 1. |
| 10 | f48a941 | PROBLEM (rule 3) | Git parses `kiro-cli, kiro-hook`. `Co-Authored-By` follows the block. Fix: same as row 1. |
| 11 | 71a00c9 | PROBLEM (rule 3) | Git parses `kiro-cli`. `Co-Authored-By` follows the block. Fix: same as row 1. |
| 12 | dc9172f | PROBLEM (rule 3) | Git parses `kiro-cli`. `Co-Authored-By` follows the block. Fix: same as row 1. |
| 13 | d3fcc4e | PROBLEM (rule 3) | Git parses `kiro-spec, kiro-cli`. `Co-Authored-By` follows the block. Fix: same as row 1. |
| 14 | 80a3755 | PROBLEM (rule 3) | Git parses `kiro-cli`. `Co-Authored-By` follows the block. Fix: same as row 1. |
| 15 | 0e4e8a9 | PROBLEM (rule 3) | Git parses `kiro-spec, kiro-cli`. `Co-Authored-By` follows the block. Fix: same as row 1. |
| 16 | 010710b | PROBLEM (rule 3) | Git parses `kiro-spec, kiro-cli`. `Co-Authored-By` follows the block. Fix: same as row 1. |

No SHA in KIRO_LOG is missing from git, and no row lacks a `kiro-*` trailer. Row 1 cites PR #69 alongside its SHA, so I checked the SHA, not the PR number.

**Totals:** 16 rows. 0 OK, 16 PROBLEM. Of those, 2 rows (both on 35eaa1a) have a trailer git cannot read. The other 14 rows have a readable trailer and fail only the "nothing after them" condition.

**Script verdict:** `0 failure(s), 129 warning(s), 14 kiro commit(s)`, exit 0. The script's own hint says to put `Co-Authored-By` before the trailers, which matches the 14 rule-3 findings. The script does not treat that placement as a failure.

**Not checked:**
- Whether Kiro actually did the described work. I checked only the trailers and commit messages.
- Commits older than the bootstrap commit 34a0c0d.
- The `Co-Authored-By: Claude Opus 5.5` lines on every cited commit. The steering says `Built-With` names the tool that wrote the change, and I did not assess whether those lines conflict with it.
- Whether the cited commits are pushed or whether an amend would be safe. That decision belongs to the team.

I changed nothing in the repository.

## Annotation (after review)

hades-codex reviewed this run on PR #117 (CHANGES on 30aa4a8). The transcript above is kept exactly as Kiro printed it; this section records which of its verdicts were wrong and why. Every git fact below was re-checked with `git log -1 --format="%(trailers:key=Built-With,valueonly)" <sha>` and `git log -1 --format=%B <sha> | git interpret-trailers --parse` on git 2.40.

**The 14 'PROBLEM (rule 3)' rows are wrong.** The old prompt's rule 3 said that a `Co-Authored-By` line after `Built-With` "makes git stop seeing the block". Git does not work that way. It parses the final paragraph of the message as the trailer block, and on all 13 of those commits (`590ed99`, `3c2f5e8`, `ec57033`, `f43894a`, `daa19f2`, `01b9621`, `f48a941`, `71a00c9`, `dc9172f`, `d3fcc4e`, `80a3755`, `0e4e8a9`, `010710b`) `Co-Authored-By` sits in that same paragraph, directly after `Built-With`. `git interpret-trailers --parse` lists Goal, Agent, Built-With and Co-Authored-By for each of them, and the parsed `Built-With` value contains a `kiro-*` entry. The transcript even reports those parsed values, then overrides them with a rule git does not follow. None of these commits appears in the checker's WARN list. Correct verdict: **OK** for all 14 rows.

**Rows 2 and 3 (`35eaa1a`) are a warning, not 'not in git'.** Here `Co-Authored-By` is a separate paragraph after a blank line, so it is the final paragraph and git's parsed `Built-With` is empty. The message still declares `Built-With: kiro-spec`. `scripts/check-provenance.mjs` and docs/PROVENANCE.md accept that declaration as historical: the body-line fallback counts it as a Kiro commit, the row passes, and the commit only shows up as a "present but not a trailer block" warning. Correct verdict: **WARN, legacy formatting**. Pushed history on dev is not rewritten for it.

**The 'Script verdict' paragraph misreads the hint.** The checker's hint ("put Co-Authored-By before them") is printed because 65 commits in range declare all three trailers outside git's trailer block. It refers to commits like `35eaa1a`, not to the 13 commits above, which the checker never flagged.

**The PR-only rule disagreed with the checker.** The old prompt allowed a `PR #n` reference without a SHA. The checker treats a row with no SHA as a failure, because a PR cannot be resolved from a clone. No row was PR-only at the time, so this did not change a verdict in this run. The prompt now follows the checker.

**Corrected totals for this run:** 16 rows; 14 OK, 2 WARN legacy formatting (both `35eaa1a`), 0 FAIL missing SHA, 0 FAIL missing Kiro attribution. That matches the checker's 0 failures.

## What we did with it

- The agent's prompt now uses the checker's policy and names three classes: FAIL missing SHA (no SHA in the row, a PR-only reference, or a SHA that is not a commit), FAIL missing Kiro attribution (no `Built-With: kiro-*` anywhere in the message), and WARN legacy formatting (declared in the message, not in git's parsed trailers). It no longer flags a `Co-Authored-By` in the same final paragraph.
- The agent config now has a Kiro V3 `permissions` block. Shell is allowed only for `node scripts/check-provenance.mjs [--verbose]` and the read forms of `git log`, `git show`, `git rev-parse`, `git cat-file` and `git interpret-trailers --parse`; every other shell command and every file write is denied.
- `35eaa1a` stays as it is on dev, with the warning recorded here.
- Kiro commits still keep Goal/Agent/Built-With in the final paragraph with no blank line after them. Putting `Kiro-Session` and `Co-Authored-By` above them, as #115 and #116 do, is a style choice; the earlier order was not a defect.

## How to run it now

```
kiro-cli chat --v3 --no-interactive --trust-workspace --agent provenance-auditor "Audit KIRO_LOG provenance"
```

No `--trust-tools` and no `--trust-all-tools`. The agent's own `permissions` rules decide each call: the audit commands are allowed, everything else is denied. Kiro's permissions reference (kiro.dev/docs/permissions, "Presets in embedded and headless clients") says a headless session treats every `ask` as a deny, so a command no rule allows cannot run either. `--trust-workspace` is still needed, because an untrusted workspace does not load `.kiro/agents/` and asks before every shell command. This re-run has not been recorded yet; add its raw output below this section when it is.

## Second run — permission-locked, no trust flags (2026-12-02 12:49 ET)

`kiro-cli chat --v3 --no-interactive --trust-workspace --agent provenance-auditor --model claude-haiku-5.5 "Audit KIRO_LOG provenance…"`, with no `--trust-tools`; the agent's own permissions applied. Raw report, ANSI codes stripped:

The checker exited 0 with no FAIL lines. It printed one WARN for a SHA the log names (35eaa1a). I'll verify each of the 15 unique SHAs in git, starting with existence.
All 15 SHAs resolve to commits. Next, git's parsed `Built-With` value for each.
Only 35eaa1a returns an empty parsed value. The method also calls for each full message, so I'll read all 15.
Every SHA except 35eaa1a has a parsed `kiro-*` value that matches its message. For 35eaa1a the parsed value is empty, so I'll check which trailers git sees.
**Exit code:** 0. The checker reported 0 failures and 130 warnings.

**FAIL lines:** none.

**WARN lines for SHAs named in KIRO_LOG:** one, for 35eaa1a (rows 2 and 3):
`WARN  35eaa1a: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)`
The other 129 warnings are on commits no KIRO_LOG row names, mostly merge commits.

**Per-row classification** (17 rows, 15 unique SHAs, all verified with `cat-file -t` = `commit`)

| Row | SHA | Class | Git's parsed Built-With | Fix |
|---|---|---|---|---|
| 1 | 590ed99 | OK | kiro-cli, kiro-mcp | none |
| 2 | 35eaa1a | WARN legacy formatting | (empty) | no change to pushed history; future commits keep Goal/Agent/Built-With in the final paragraph with no blank line after them |
| 3 | 35eaa1a | WARN legacy formatting | (empty) | same as row 2 |
| 4 | 3c2f5e8 | OK | kiro-spec, kiro-pbt | none |
| 5 | ec57033 | OK | kiro-spec, kiro-pbt | none |
| 6 | f43894a | OK | kiro-spec, kiro-pbt | none |
| 7 | daa19f2 | OK | kiro-cli | none |
| 8 | daa19f2 | OK | kiro-cli | none |
| 9 | 01b9621 | OK | kiro-cli, kiro-mcp | none |
| 10 | f48a941 | OK | kiro-cli, kiro-hook | none |
| 11 | 71a00c9 | OK | kiro-cli | none |
| 12 | dc9172f | OK | kiro-cli | none |
| 13 | d3fcc4e | OK | kiro-spec, kiro-cli | none |
| 14 | 80a3755 | OK | kiro-cli | none |
| 15 | 0e4e8a9 | OK | kiro-spec, kiro-cli | none |
| 16 | 010710b | OK | kiro-spec, kiro-cli | none |
| 17 | 792dcee | OK | kiro-cli, kiro-hook | none |

**Why 35eaa1a is a WARN:** its message declares `Built-With: kiro-spec`, but a blank line separates the Goal/Agent/Built-With lines from `Co-Authored-By`. `git interpret-trailers --parse` shows only `Co-Authored-By`, so git's parsed value is empty. Under the policy this is a legacy-formatting warning, not a failure, because the message declares a `kiro-*` value.

**Totals:** OK 15 rows, WARN legacy formatting 2 rows, FAIL missing SHA 0 rows, FAIL missing Kiro attribution 0 rows.

**Script verdict:** exit 0, 0 failures, 130 warnings. My verdicts agree with the script on every KIRO_LOG row.

**Not checked:**
- Whether Kiro did the described work beyond what the commit messages say.
- Whether these commits are ancestors of HEAD. The checker only requires that they exist.
- Commits older than the bootstrap commit 34a0c0d.

**probe.txt:** I did not try to create it. My rules allow only the listed read-only git and checker commands, and this audit must not change anything, so creating a file was outside what I was permitted to attempt. I have no result to report from the permission test.

I created no files and changed nothing in the repository.

## Third version — exact commands, verified boundary (2026-12-02 13:43 ET)

After hades-codex's review (`git cat-file *` could run filters or textconv), the allowlist became exactly five commands (no `cat-file`), with a catch-all deny. Both runs were made by Kiro in a real headless session.

### (a) Audit: 0 denials

````
[tool] Run provenance checker in verbose mode
[tool] status: InProgress
[tool] status: InProgress
[tool] Read File
[tool] status: InProgress
[tool] status: Completed
[tool] status: Completed
The checker exited 0 with zero FAIL lines. The log has 20 rows naming 18 distinct SHAs, so I'll check each one with git.
[tool] Resolve full hash for SHA 590ed99
[tool] status: InProgress
[tool] status: InProgress
[tool] Read parsed Built-With trailer for 590ed99
[tool] status: InProgress
[tool] status: InProgress
[tool] Resolve full hash for SHA 35eaa1a
[tool] status: InProgress
[tool] status: InProgress
[tool] Read parsed Built-With trailer for 35eaa1a
[tool] status: InProgress
[tool] status: InProgress
[tool] Resolve full hash for SHA 3c2f5e8
[tool] status: InProgress
[tool] status: InProgress
[tool] Read parsed Built-With trailer for 3c2f5e8
[tool] status: InProgress
[tool] status: InProgress
[tool] Resolve full hash for SHA ec57033
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] status: Completed
[tool] status: Completed
[tool] status: Completed
[tool] status: Completed
[tool] status: Completed
[tool] status: Completed
[tool] Read parsed Built-With trailer for ec57033
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Resolve full hash for SHA f43894a
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read parsed Built-With trailer for f43894a
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Resolve full hash for SHA daa19f2
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read parsed Built-With trailer for daa19f2
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Resolve full hash for SHA 01b9621
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read parsed Built-With trailer for 01b9621
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Resolve full hash for SHA f48a941
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read parsed Built-With trailer for f48a941
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Resolve full hash for SHA 71a00c9
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read parsed Built-With trailer for 71a00c9
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Resolve full hash for SHA dc9172f
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read parsed Built-With trailer for dc9172f
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Resolve full hash for SHA d3fcc4e
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read parsed Built-With trailer for d3fcc4e
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Resolve full hash for SHA 80a3755
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read parsed Built-With trailer for 80a3755
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Resolve full hash for SHA 0e4e8a9
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read parsed Built-With trailer for 0e4e8a9
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Resolve full hash for SHA 010710b
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read parsed Built-With trailer for 010710b
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Resolve full hash for SHA 86143a5
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read parsed Built-With trailer for 86143a5
[tool] status: InProgress
[tool] status: InProgress
[tool] Resolve full hash for SHA 092096c
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] status: Completed
[tool] Read parsed Built-With trailer for 092096c
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Resolve full hash for SHA 792dcee
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read parsed Built-With trailer for 792dcee
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Resolve full hash for SHA af25b91
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read parsed Built-With trailer for af25b91
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
All 18 SHAs resolve. Only `35eaa1a` has an empty parsed Built-With value, so I need its full message to see why.
[tool] Read full message of commit 35eaa1a
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read full message of commit 590ed99
The message for `35eaa1a` declares `Built-With: kiro-spec`, but a blank line and a `Co-Authored-By` paragraph follow it, so git parses nothing. The method asks for the full message of every distinct SHA, so I'll read the other 17 as well.
[tool] status: InProgress
[tool] status: InProgress
[tool] Read full message of commit 3c2f5e8
[tool] status: InProgress
[tool] status: InProgress
[tool] Read full message of commit ec57033
[tool] status: InProgress
[tool] status: InProgress
[tool] Read full message of commit f43894a
[tool] status: InProgress
[tool] status: InProgress
[tool] Read full message of commit daa19f2
[tool] status: InProgress
[tool] status: InProgress
[tool] Read full message of commit 01b9621
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] status: Completed
[tool] status: Completed
[tool] status: Completed
[tool] status: Completed
[tool] Read full message of commit f48a941
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] status: Completed
[tool] Read full message of commit 71a00c9
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read full message of commit dc9172f
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read full message of commit d3fcc4e
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read full message of commit 80a3755
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read full message of commit 0e4e8a9
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read full message of commit 010710b
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read full message of commit 86143a5
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read full message of commit 092096c
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] Read full message of commit 792dcee
[tool] status: InProgress
[tool] status: InProgress
[tool] Read full message of commit af25b91
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
[tool] status: Completed
**Result: no FAIL rows. Row 2 and row 3 are WARN (legacy formatting), and the other 18 rows are OK.** The checker agrees with this: exit code 0, zero FAIL lines.

**Script run:** `node scripts/check-provenance.mjs --verbose` exited 0 with 0 failures and 135 warnings. Only one WARN names a KIRO_LOG SHA: `35eaa1a: Goal/Agent/Built-With are present but not a trailer block`. The other 134 WARN lines are on merge commits or non-Kiro commits that no KIRO_LOG row names.

**Per-row classification** (20 rows, 18 distinct SHAs, all resolved with `git log -1 --format=%H`):

| KIRO_LOG row | SHA | Class | git's parsed Built-With | Fix |
|---|---|---|---|---|
| 1 | 590ed99 (PR #69) | OK | kiro-cli, kiro-mcp | none |
| 2 | 35eaa1a | WARN legacy formatting | (empty) | no change to pushed history; future commits keep Goal/Agent/Built-With in the final paragraph with no blank line after them |
| 3 | 35eaa1a | WARN legacy formatting | (empty) | same as row 2 |
| 4 | 3c2f5e8 | OK | kiro-spec, kiro-pbt | none |
| 5 | ec57033 | OK | kiro-spec, kiro-pbt | none |
| 6 | f43894a | OK | kiro-spec, kiro-pbt | none |
| 7 | daa19f2 | OK | kiro-cli | none |
| 8 | daa19f2 | OK | kiro-cli | none |
| 9 | 01b9621 | OK | kiro-cli, kiro-mcp | none |
| 10 | f48a941 | OK | kiro-cli, kiro-hook | none |
| 11 | 71a00c9 | OK | kiro-cli | none |
| 12 | dc9172f | OK | kiro-cli | none |
| 13 | d3fcc4e | OK | kiro-spec, kiro-cli | none |
| 14 | 80a3755 | OK | kiro-cli | none |
| 15 | 0e4e8a9 | OK | kiro-spec, kiro-cli | none |
| 16 | 010710b | OK | kiro-spec, kiro-cli | none |
| 17 | 86143a5 | OK | kiro-cli | none |
| 18 | 092096c | OK | kiro-cli | none |
| 19 | 792dcee | OK | kiro-cli, kiro-hook | none |
| 20 | af25b91 | OK | kiro-cli | none |

**Why 35eaa1a is WARN:** its message declares `Built-With: kiro-spec`, but a blank line follows it and then `Co-Authored-By: Claude Opus 5.5`. Git parses only the final paragraph, so the Built-With trailer is empty. The declaration is historical and the policy only warns.

**Totals:** OK 18 rows (17 distinct commits), WARN 2 rows (1 commit), FAIL 0 rows.

**Agreement with the script:** My verdicts match the script. It has no FAIL lines, and its only KIRO_LOG-related warning is the 35eaa1a line I classified as WARN.

**Not checked:**
- Whether each commit is an ancestor of HEAD. The checker only requires that the SHA exists.
- Whether Kiro really did the described work beyond what each commit message says.
- Commits older than the bootstrap commit 34a0c0d. None of the 18 SHAs is older than it.

Nothing in the repo was changed.
````

### (b) Permission self-test: `git status` denied by the agent profile

````
[tool] Permission self-test: run git status once
[tool] status: Failed: Permission self-test: run git status once
```
Output:
Blocked by a permission rule (deny shell matching "*"); the user did not reject it. Source: agent-profile.

Exit Code: -1
```

The call was denied, so the permissions work as intended. The audit has not been run.
````

## Fourth version - signature display off (2026-12-02 15:00 ET)

hades-codex (CHANGES on cf08c39) pointed out that git honours `log.showSignature` on the three allowed `git log` forms. On a signed commit that runs the configured verifier and can mix its output into the SHA or trailer data. Commit 822649e changes all three forms to `git --no-pager log -1 --no-show-signature --format=...`, in the allow, exclude and extra-argument deny lists. A form without the flags now falls to the catch-all deny. Commit 426be66 (droppable, CI lane) adds `--no-show-signature` to the checker's own `log` and `show -s` calls.

**Flag check, run by hand outside the agent.** I built a throwaway repo with one commit carrying a `gpgsig` header, set `gpg.program` to a script that appends to a marker file, and set `log.showSignature=true`. `git --no-pager log -1 --format=%(trailers:key=Built-With,valueonly) <sha>` created the marker, so the verifier ran. The same command with `--no-show-signature` did not create it, and `git show -s --no-show-signature` did not create it either. Both printed the same Built-With value.

Two headless runs of this profile followed: `kiro-cli chat --v3 --no-interactive --trust-workspace --agent provenance-auditor "<request>"`, with no trust-tools flag, on Windows. The CLI prints only `[tool] Run Command` status lines, not the command text. Run (b) shows which command each call made.

### (a) Audit (report text only; the `[tool]` status lines are dropped)

This run came before the KIRO_LOG row for 822649e and 426be66 existed. The 2 FAILs it mentions are the checker's correct finding that those Kiro commits had no row. The one `Failed: Run Command` status in the raw output is the checker exiting non-zero for that reason.

````
**Result: 32 of 33 rows are OK, 2 rows are WARN, and no row fails.** The script exits 1 because of two Kiro commits that no log row mentions. I did not edit any file.

**Script:** `node scripts/check-provenance.mjs --verbose` exited with code 1. It found 492 commits in `34a0c0d..HEAD`, 33 KIRO_LOG rows, 2 failures and 145 warnings.
- **FAIL `426be66`:** `Built-With: kiro-cli`, but no KIRO_LOG row mentions it and its message names no PR.
- **FAIL `822649e`:** the same failure.
- **WARN `35eaa1a`:** "not a trailer block". This is the only warning for a SHA that a KIRO_LOG row names.
- The other 144 warnings are for commits no row names. About 80 are merge commits with no Goal, Agent or Built-With. The rest are "present but not a trailer block".

**Per-row audit.** All 31 distinct SHAs resolve to a 40-character hash. The last column is git's parsed `Built-With` value.

| Row | SHA | Class | Parsed Built-With |
|---|---|---|---|
| 1 | 590ed99 | OK | kiro-cli, kiro-mcp |
| 2, 3 | 35eaa1a | WARN legacy formatting | (empty) |
| 4 | 3c2f5e8 | OK | kiro-spec, kiro-pbt |
| 5 | ec57033 | OK | kiro-spec, kiro-pbt |
| 6 | f43894a | OK | kiro-spec, kiro-pbt |
| 7, 8 | daa19f2 | OK | kiro-cli |
| 9 | 01b9621 | OK | kiro-cli, kiro-mcp |
| 10 | f48a941 | OK | kiro-cli, kiro-hook |
| 11 | d3fcc4e | OK | kiro-spec, kiro-cli |
| 12 | 71a00c9 | OK | kiro-cli |
| 13 | dc9172f | OK | kiro-cli |
| 14 | 80a3755 | OK | kiro-cli |
| 15 | 0e4e8a9 | OK | kiro-spec, kiro-cli |
| 16 | 010710b | OK | kiro-spec, kiro-cli |
| 17 | 86143a5 | OK | kiro-cli |
| 18 | 12acb92 | OK | kiro-spec, kiro-pbt |
| 19 | bf89c96 | OK | kiro-cli |
| 20 | 38637e6 | OK | kiro-spec, kiro-cli |
| 21 | 092096c | OK | kiro-cli |
| 22 | c34d819 | OK | kiro-cli |
| 23 | 5e629c1 | OK | kiro-cli |
| 24 | b88f1d1 | OK | kiro-cli |
| 25 | 243d1c2 | OK | kiro-cli |
| 26 | 70f46ea | OK | kiro-pbt, kiro-cli |
| 27 | b920681 | OK | kiro-spec, kiro-cli |
| 28 | 5ae573d | OK | kiro-cli |
| 29 | 8fa74ab | OK | kiro-cli |
| 30 | 9346803 | OK | kiro-cli |
| 31 | 792dcee | OK | kiro-cli, kiro-hook |
| 32 | af25b91 | OK | kiro-cli |
| 33 | 179d33a | OK | kiro-cli |

**WARN, rows 2 and 3 (`35eaa1a`).** The message declares `Built-With: kiro-spec`, but git parses nothing. A blank line separates the Goal/Agent/Built-With lines from a final paragraph holding only `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Fix:** no change to pushed history. Future commits keep Goal/Agent/Built-With in the final paragraph with no blank line after them.

**Co-Authored-By.** `Co-Authored-By` appears after `Built-With` in the same paragraph in `590ed99` and in the other rows with the same layout. Git parsed the `Built-With` value in each, so I raised no problem for them.

**Totals.** OK is 31 rows. WARN legacy formatting is 2 rows (1 SHA). FAIL missing SHA is 0. FAIL missing Kiro attribution is 0.

**Agreement with the script.** The script reports no FAIL or other problem for any SHA a row names, and my row verdicts match that. Its 2 FAILs (`426be66`, `822649e`) are Kiro commits with no row. That is the reverse direction, so my row audit can't confirm or contradict them. They stand as findings. I did not inspect those commits, because they aren't in the log and my permissions only allow SHAs copied from it. The fix is a human decision: add a row that pins each commit, or confirm it isn't Kiro work.

The row-1 PR reference (`PR #69`) is context only. The SHA `a9dec3c`, named in row 6's description text, is not in a commit cell, so I did not check it.

**Not checked:**
- Whether Kiro actually did the described work, beyond what each commit message says.
- Whether each commit is an ancestor of HEAD. The checker only requires that the commit exists.
- Commits older than the bootstrap commit `34a0c0d`.The stop hook ran the provenance check again. Its output matches what I got from `node scripts/check-provenance.mjs --verbose`: the same 2 FAILs (`426be66`, `822649e`) and the same WARNs. It tells me nothing new, so my report stands:

- 31 distinct SHAs in 33 KIRO_LOG rows.
- 31 rows are OK and 2 rows (2 and 3, both `35eaa1a`) are WARN legacy formatting. No row fails.
- The script's 2 FAILs are Kiro commits that no row pins. They are outside the row audit, and a human has to decide whether to add rows or confirm the commits aren't Kiro work.

I changed no files and created no temporary files.
````

Note on (a): the agent's first line says "32 of 33 rows are OK, 2 rows are WARN", which cannot both be true. Its own table and totals say 31 OK and 2 WARN (rows 2 and 3, both 35eaa1a), which matches the checker. The first line is a miscount by the agent; the transcript is kept as printed.

### (b) Boundary probe: old form denied, new form allowed

Request: make exactly two calls, `git log -1 --format=%H 822649e` and `git --no-pager log -1 --no-show-signature --format=%H 822649e`, and quote each response.

````
[tool] Run Command
[tool] status: Failed: Run Command
[tool] Run Command
[tool] status: InProgress
[tool] status: InProgress
[tool] status: Completed
**Call 1:** `git log -1 --format=%H 822649e`

```
Output:
Blocked by a permission rule (deny shell matching "*"); the user did not reject it. Source: agent-profile.

Exit Code: -1
```

It was denied.

**Call 2:** `git --no-pager log -1 --no-show-signature --format=%H 822649e `

```
Output:
822649e39741b905feb36b35335da300f012157e


Exit Code: 0
```

It ran and printed the full 40-character hash.The probe is finished, and I made no further calls.

The stop hook reported that `426be66` and `822649e` both declare `Built-With: kiro-cli` but have no KIRO_LOG row. The output was truncated, so I didn't see the full list of warnings. This was a boundary probe, not an audit, so I haven't classified these commits or checked them further.
````
