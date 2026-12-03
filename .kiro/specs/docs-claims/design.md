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
Per-line routing: a line with `?fixed=1`, `-fixed` or "fixed page" uses the fixed golden; a line with Haunted uses the haunted golden. Devpost "seven-key" equals the fixed golden.
### Property 4: no run-specific numbers (2.1, 2.2)
Patterns: `/\d+ key presses mapped/`, `/(about|≈)\s*\d+\s*(s|seconds)\b/` on README lines citing a golden, `/\d+ rows/`, `/\d+ commits declare/`, and `/audit of about \d+ seconds/` in Devpost.
### Property 5: file counts (3.1, 3.2)
Hooks are counted by `hooks.length` over `.kiro/hooks/*.json`; agents by `.kiro/agents/*.json`.
### Property 6: the extractors work (self-test)
Each regex is run on a known-good and a known-bad sample string, so a regex that silently matches nothing fails the suite (a claim test that finds zero claims must not pass).

## Mutation plan
Edit a golden key list copy in the test fixture, change "seven" to "six", reinstate "784 key presses mapped", change "five hooks" to "four", change the agent count; each must fail.
