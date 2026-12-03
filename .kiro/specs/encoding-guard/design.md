# Design Document

## Overview

`scripts/check-encoding.mjs` is a dependency-free Node script with the same structure as
`scripts/check-provenance.mjs`: pure functions are exported for tests, and `main(argv)` runs only
when the file is the entry point. Node's `TextDecoder` has no cp437 decoder, so the script carries
the 128-character upper half of code page 437 as a constant (`CP437_HIGH`, generated from .NET's
`Encoding.GetEncoding(437)` for bytes `0x80`-`0xFF`) and builds a reverse map from character to byte.

## Components

| Export | Does |
|---|---|
| `CP437_HIGH` | string of 128 characters; index `i` is the cp437 character for byte `0x80 + i` |
| `cp437Byte(ch)` | the byte for a cp437 character, or `undefined` for any other character |
| `garble(s)` | UTF-8 encode `s`, map bytes `>= 0x80` through `CP437_HIGH` (test oracle and documentation) |
| `findMojibake(text)` | list of `{ index, length, sequence, repair }`, left to right, no overlap |
| `repairText(text)` | `text` with every found sequence replaced by its repair |
| `lineColumn(text, index)` | 1-based line and column (UTF-16 units) |
| `main(argv)` | file selection, reporting, `--fix`, exit code |

### `findMojibake`

```
i = 0
while i < text.length:
  b = cp437Byte(text[i])
  need = 1 if 0xC2<=b<=0xDF, 2 if 0xE0<=b<=0xEF, 3 if 0xF0<=b<=0xF4, else 0
  if need > 0 and the next `need` characters are all cp437 characters with bytes 0x80-0xBF:
      bytes = [b, ...their bytes]
      repair = TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)   // throws on overlong/surrogate/>U+10FFFF
      if it did not throw: record { index: i, length: need+1, repair }; i += need+1; continue
  i += 1
```

Every cp437 character is a single UTF-16 unit (all are in the BMP), so indexing by UTF-16 unit is
exact. The fatal decoder enforces the UTF-8 rules for the second byte (`E0` needs `A0`-`BF`, `ED`
needs `80`-`9F`, `F0` needs `90`-`BF`, `F4` needs `80`-`8F`) without re-implementing them.
`ignoreBOM: true` matters: each candidate is decoded on its own, so without it a candidate EF BB BF
is taken as a byte order mark and decodes to the empty string, and `repairText(garble('x\uFEFFy'))`
returned `'xy'` (found by hades-codex on #141; the random runs had not drawn U+FEFF). The file-level
decoder keeps the default, so a real BOM at the start of a file is still dropped (Requirement 3.1).

### File selection and I/O

No arguments: `git ls-files -z --cached --others --exclude-standard`, filtered to paths that exist.
Every path, listed or given, is checked with `lstatSync` first. A symbolic link is reported as
`<path>: symbolic link, skipped` and never read or written, because `readFileSync`/`writeFileSync`
follow the link and `--fix` could rewrite a file outside the repository. `lstatSync` only looks at
the last component, so the checker also walks the directories on the way to the path, one `lstatSync`
each: below the working directory when the path is inside it, from the filesystem root otherwise
(Requirement 4.6). A tracked `docs/notes.md` whose `docs/` was replaced by a link to another
directory is reported as `docs/notes.md: inside symbolic link docs, skipped`. Node reports a Windows
junction as a symbolic link, so junctions are covered too. A working directory that itself sits under
a link is not affected, because the walk starts at the working directory. Anything else that is not a
regular file is skipped silently. Out of scope: a hard link (git never creates one on checkout), and a
link swapped in between the check and the write.
Each file is read as bytes. A NUL byte means binary, so the file is skipped. Otherwise the file is
decoded with a fatal UTF-8 decoder, and a decode error is a failure ("not valid UTF-8"). On dev
(2026-12-02) no tracked file is invalid UTF-8 and none has a BOM, so this adds no noise.

`--fix` writes `repairText(text)` back with `writeFileSync(path, text, 'utf8')`, which writes no BOM.

The detection is a heuristic. Text that really is a run of cp437 characters (box drawing such as
U+251C U+2502) has the same shape as mojibake and would be rewritten (to U+00F3). No such text is in
the repository today, but a check run that reports hits ends with a caution line telling the user to
inspect each reported line before `--fix` (Requirement 3.4), and the script header says the same.

## Correctness Properties

**Property 1 - Garbling is always found.** For every string `s` (full Unicode, including astral code
points and the cp437 characters themselves), `findMojibake(garble(s))` returns one sequence per
non-ASCII code point of `s`, in order, and the repairs are those code points.
The generator includes U+FEFF among its weighted constants, so the BOM case is drawn often instead
of by luck. _Validates: Requirements 1.1, 1.4, 1.5._

**Property 2 - Repair is the exact inverse.** For every string `s`, `repairText(garble(s)) === s`.
_Validates: Requirements 3.1, 3.2._

**Property 3 - No lead character, no finding.** For every string with no cp437 lead character (other
cp437 characters, such as continuations like `é` or `ù`, and Latin-1 letters are allowed),
`findMojibake` returns `[]` and `repairText` returns the input unchanged. The generator decides
what a lead is from `CP437_HIGH` directly, not from `cp437Byte`, so a broken `cp437Byte` cannot
also change the generated input.
_Validates: Requirement 1.3._

**Property 4 - Mixed text is repaired locally.** For every pair of strings `a` (with no cp437
character) and `s`, and any interleaving `a1 + garble(s1) + a2 + garble(s2) + a3`,
`repairText` gives `a1 + s1 + a2 + s2 + a3`, and every reported `index` points at the first character
of a garbled part. _Validates: Requirements 1.1, 3.1._

**Property 5 - Invalid UTF-8 shapes are not reported.** For every lead byte and continuation
bytes that form an overlong encoding, a surrogate or a code point above U+10FFFF, the cp437 rendering
of those bytes yields no sequence. _Validates: Requirement 1.2._

**Property 6 - Positions are exact.** For every text and index, `lineColumn` agrees with counting
`\n` in `text.slice(0, index)`. _Validates: Requirement 2.1._

Each property runs `NUM_RUNS` (200) cases, from `packages/core/src/test-arbitraries.ts`. fast-check
prints the seed of any failure, as in the core suites.

## Hook

`.kiro/hooks/encoding-guard.json` (v1 shape, like the other hooks) has two hooks:

- `Stop`: `pnpm -s check:encoding`, so a turn that wrote files through the shell is checked before
  the agent reports back.
- `PostFileSave` with matcher `(^|[\\/])(docs|\.kiro)[\\/]`: the same command when a doc or spec is
  saved in the IDE. The matcher follows the steering lesson that matchers are unanchored regexes over
  absolute paths, with backslashes on Windows.

`scripts/check-hooks.mjs` only accepts `pnpm` commands that resolve to a script, so the hook depends
on the root `check:encoding` script. If the droppable `package.json` commit is dropped, the hook
commit must be dropped with it, and the PR says so.

## Error handling

`main` is wrapped like `check-provenance.mjs`: any thrown error prints `encoding: crashed - <message>`
and sets exit code 2.

## Testing strategy

`scripts/__tests__/check-encoding.test.mjs` runs under the existing `pnpm test:scripts` (Vitest,
`--dir scripts`). It holds Properties 1-6, plus examples: the table compared code point by code point with Python's
`cp437` codec (a second source next to .NET), the exact U+251C U+00F9 → `×` case Codex found, the
U+0393 U+00C7 U+00F6 → `—` case, a 4-byte emoji, a clean string with `— › · × é`, an interior U+FEFF,
the box-drawing false positive, a tracked symlink to a file outside the repository (skipped where the
OS refuses to create symlinks, such as Windows without Developer Mode), a tracked file under a
directory replaced by a link to a directory outside the repository (created as a junction, which
Windows allows without Developer Mode, so this one runs on every OS), and a `main` run against a temp
git repository for exit codes 0 and 1 and for `--fix`. Requirement 7.1 is checked by a one-off
command recorded in the PR, not by a test: the test suite should not depend on a historical commit
being present in a shallow clone.
