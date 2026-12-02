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
