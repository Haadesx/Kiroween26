# G-51 — provenance-auditor custom agent: first real run

Command: `kiro-cli chat --v3 --no-interactive --trust-workspace --agent provenance-auditor --model claude-haiku-5.5 --trust-tools=read,shell "Audit KIRO_LOG provenance"` on 2026-12-02 12:11 ET, branch kiro/provenance-agent at d679a4f (dev). Raw final report, ANSI codes stripped:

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

## What we did with it

- The 14 'rule 3' rows are real: our earlier Kiro commits put `Co-Authored-By` after `Built-With`, while CONTRIBUTING.md wants the three trailers last. Git still parses them. From now on, Kiro commits put `Kiro-Session` and `Co-Authored-By` above `Goal/Agent/Built-With`. The open PRs #115 and #116 were re-committed that way.
- `35eaa1a` (already on dev) has a blank line splitting its trailer block, so git can't read its `Built-With`. A pushed commit on dev is not rewritten; the row stays, and this note records why.
