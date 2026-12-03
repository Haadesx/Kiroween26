// @vitest-environment node
// Spec: .kiro/specs/encoding-guard/ (Properties 1-6 of design.md). Mojibake in this file is written
// with \u escapes so the file passes the check it tests.
import { Buffer } from 'node:buffer';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';

import { NUM_RUNS } from '../../packages/core/src/test-arbitraries.ts';
import { CP437_HIGH, cp437Byte, findMojibake, garble, lineColumn, main, repairText } from '../check-encoding.mjs';

const run = { numRuns: NUM_RUNS };
const SCRIPT = resolve(import.meta.dirname, '..', 'check-encoding.mjs');
const CP437 = new Set(CP437_HIGH);

const codePoint = (lo, hi) => fc.integer({ min: lo, max: hi }).map((n) => String.fromCodePoint(n));
/** Any Unicode scalar value (no lone surrogates), weighted towards the non-ASCII cases that matter. */
const scalar = fc.oneof(
  codePoint(0x20, 0x7e),
  codePoint(0x80, 0x7ff),
  fc.oneof(codePoint(0x800, 0xd7ff), codePoint(0xe000, 0xffff)),
  codePoint(0x10000, 0x10ffff),
  fc.constantFrom(...CP437_HIGH, '\u2014', '\u203a', '\u00d7', '\u00b7', '\ufeff', '\n'),
);
const text = fc.string({ unit: scalar, maxLength: 40 });
/** Text that contains no cp437 character at all (ASCII is allowed). */
const clean = fc.string({ unit: scalar.filter((c) => !CP437.has(c)), maxLength: 40 });
/** Text with no cp437 lead character (bytes C2-F4); other cp437 characters, such as continuations, are allowed. */
// Uses the table, not cp437Byte, so a broken cp437Byte cannot also change what this generator produces.
const isLead = (c) => CP437_HIGH.indexOf(c) >= 0xc2 - 0x80 && CP437_HIGH.indexOf(c) <= 0xf4 - 0x80;
const noLead = fc.string({
  unit: fc.oneof(scalar, codePoint(0xc0, 0xff), fc.constantFrom(...CP437_HIGH)).filter((c) => !isLead(c)),
  maxLength: 40,
});
const nonAscii = (s) => [...s].filter((c) => c.codePointAt(0) >= 0x80);
const cp = (bytes) => bytes.map((b) => (b < 0x80 ? String.fromCharCode(b) : CP437_HIGH[b - 0x80])).join('');
const cont = fc.integer({ min: 0x80, max: 0xbf });

describe('encoding-guard properties', () => {
  it('Property 1: every non-ASCII code point of s is found once, in order, in garble(s)', () => {
    fc.assert(
      fc.property(text, (s) => {
        expect(findMojibake(garble(s)).map((hit) => hit.repair)).toEqual(nonAscii(s));
      }),
      run,
    );
  });

  it('Property 2: repairText(garble(s)) === s', () => {
    fc.assert(
      fc.property(text, (s) => {
        expect(repairText(garble(s))).toBe(s);
      }),
      run,
    );
  });

  it('Property 3: text with no cp437 lead character has no finding and is left unchanged', () => {
    fc.assert(
      fc.property(noLead, (s) => {
        expect(findMojibake(s)).toEqual([]);
        expect(repairText(s)).toBe(s);
      }),
      run,
    );
  });

  it('Property 4: garbled parts inside clean text are repaired in place and nothing else moves', () => {
    fc.assert(
      fc.property(clean, text, clean, text, clean, (a1, s1, a2, s2, a3) => {
        const g1 = garble(s1);
        const g2 = garble(s2);
        const mixed = a1 + g1 + a2 + g2 + a3;
        expect(repairText(mixed)).toBe(a1 + s1 + a2 + s2 + a3);
        const start1 = a1.length;
        const start2 = a1.length + g1.length + a2.length;
        for (const hit of findMojibake(mixed)) {
          const inFirst = hit.index >= start1 && hit.index + hit.length <= start1 + g1.length;
          const inSecond = hit.index >= start2 && hit.index + hit.length <= start2 + g2.length;
          expect(inFirst || inSecond).toBe(true);
        }
      }),
      run,
    );
  });

  it('Property 5: lead + continuation shapes that are not valid UTF-8 are not reported', () => {
    const invalid = fc.oneof(
      fc.tuple(fc.constant(0xe0), fc.integer({ min: 0x80, max: 0x9f }), cont), // overlong 3-byte
      fc.tuple(fc.constant(0xed), fc.integer({ min: 0xa0, max: 0xbf }), cont), // UTF-16 surrogate
      fc.tuple(fc.constant(0xf0), fc.integer({ min: 0x80, max: 0x8f }), cont, cont), // overlong 4-byte
      fc.tuple(fc.constant(0xf4), fc.integer({ min: 0x90, max: 0xbf }), cont, cont), // above U+10FFFF
      fc.tuple(fc.integer({ min: 0xe0, max: 0xef }), cont), // one continuation short
      fc.tuple(fc.integer({ min: 0xf0, max: 0xf4 }), cont, cont), // one continuation short
    );
    fc.assert(
      fc.property(invalid, clean, (bytes, after) => {
        expect(findMojibake(cp(bytes) + 'x' + after)).toEqual([]);
      }),
      run,
    );
  });

  it('Property 6: lineColumn agrees with counting newlines before the index', () => {
    fc.assert(
      fc.property(
        text.chain((t) => fc.tuple(fc.constant(t), fc.integer({ min: 0, max: t.length }))),
        ([t, index]) => {
          let line = 1;
          let column = 1;
          for (let i = 0; i < index; i++) {
            if (t[i] === '\n') {
              line++;
              column = 1;
            } else column++;
          }
          expect(lineColumn(t, index)).toEqual({ line, column });
        },
      ),
      run,
    );
  });
});

describe('encoding-guard examples', () => {
  it("has the same cp437 table as Python 3.10's cp437 codec (an independent source from .NET)", () => {
    // python -c "print(','.join('%04X' % ord(c) for c in bytes(range(0x80, 0x100)).decode('cp437')))"
    const python =
      '00C7,00FC,00E9,00E2,00E4,00E0,00E5,00E7,00EA,00EB,00E8,00EF,00EE,00EC,00C4,00C5,00C9,00E6,00C6,00F4,00F6,00F2,00FB,00F9,00FF,00D6,00DC,00A2,00A3,00A5,20A7,0192,' +
      '00E1,00ED,00F3,00FA,00F1,00D1,00AA,00BA,00BF,2310,00AC,00BD,00BC,00A1,00AB,00BB,2591,2592,2593,2502,2524,2561,2562,2556,2555,2563,2551,2557,255D,255C,255B,2510,' +
      '2514,2534,252C,251C,2500,253C,255E,255F,255A,2554,2569,2566,2560,2550,256C,2567,2568,2564,2565,2559,2558,2552,2553,256B,256A,2518,250C,2588,2584,258C,2590,2580,' +
      '03B1,00DF,0393,03C0,03A3,03C3,00B5,03C4,03A6,0398,03A9,03B4,221E,03C6,03B5,2229,2261,00B1,2265,2264,2320,2321,00F7,2248,00B0,2219,00B7,221A,207F,00B2,25A0,00A0';
    expect([...CP437_HIGH].map((c) => c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')).join(',')).toBe(
      python,
    );
  });

  it('maps the cp437 table the way .NET Encoding 437 does at the bytes this repo hit', () => {
    expect(CP437_HIGH).toHaveLength(128);
    expect(new Set(CP437_HIGH).size).toBe(128);
    expect(cp437Byte('\u251c')).toBe(0xc3);
    expect(cp437Byte('\u00f9')).toBe(0x97);
    expect(cp437Byte('\u0393')).toBe(0xe2);
    expect(cp437Byte('\u00c7')).toBe(0x80);
    expect(cp437Byte('\u00a0')).toBe(0xff);
    expect(cp437Byte('a')).toBeUndefined();
  });

  it('finds the two-byte multiplication sign that the first G-60 scan missed', () => {
    const line = 'inside a 480\u251c\u00f9400 viewport';
    expect(findMojibake(line)).toEqual([{ index: 12, length: 2, sequence: '\u251c\u00f9', repair: '\u00d7' }]);
    expect(repairText(line)).toBe('inside a 480\u00d7400 viewport');
  });

  it('repairs the three-byte em dash and a four-byte emoji', () => {
    expect(repairText('a \u0393\u00c7\u00f6 b')).toBe('a \u2014 b');
    expect(repairText(garble('ghost \u{1F47B}'))).toBe('ghost \u{1F47B}');
    expect(findMojibake(garble('\u{1F47B}'))[0].length).toBe(4);
  });

  it('keeps an interior U+FEFF: EF BB BF is a character inside text, not a byte order mark', () => {
    // hades-codex on #141: a per-candidate decoder without ignoreBOM turned this into 'xy'.
    expect(repairText(garble('x\ufeffy'))).toBe('x\ufeffy');
    expect(findMojibake(garble('\ufeff'))).toEqual([
      { index: 0, length: 3, sequence: '\u2229\u2557\u2510', repair: '\ufeff' },
    ]);
  });

  it('is a heuristic: real cp437 box drawing has the shape of mojibake (Requirement 3.4)', () => {
    // U+251C U+2502 are bytes C3 B3, the UTF-8 for U+00F3. This is why the CLI prints a caution.
    expect(repairText('\u251c\u2502')).toBe('\u00f3');
  });

  it('leaves the characters this repo really uses alone', () => {
    const line = 'Rule: product.md \u203a Demo \u2014 480\u00d7400 \u00b7 caf\u00e9 \u03a3 \u2502 \u{1F47B}';
    expect(findMojibake(line)).toEqual([]);
  });
});

describe('encoding-guard CLI', () => {
  let dir;
  afterEach(() => {
    if (dir !== undefined) rmSync(dir, { recursive: true, force: true });
    dir = undefined;
  });

  function repo(files) {
    dir = mkdtempSync(join(tmpdir(), 'tq-encoding-'));
    execFileSync('git', ['init', '-q'], { cwd: dir });
    for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
    return dir;
  }
  function capture(argv, cwd) {
    const out = [];
    const err = [];
    const code = main(argv, { cwd, log: (l) => out.push(l), error: (l) => err.push(l) });
    return { code, out, err };
  }

  it('exits 0 on clean files and reports the scan count', () => {
    const cwd = repo({ 'a.md': 'clean \u2014 text\n', 'b.ts': 'const x = 1;\n' });
    const { code, out, err } = capture([], cwd);
    expect(code).toBe(0);
    expect(err).toEqual([]);
    expect(out).toEqual(['encoding: 0 mojibake sequence(s) in 0 file(s), 2 file(s) scanned']);
  });

  it('exits 1 and names path:line:column, the bytes and the repair', () => {
    const cwd = repo({ 'a.md': 'ok\nsize 480\u251c\u00f9400\n' });
    const { code, err, out } = capture([], cwd);
    expect(code).toBe(1);
    expect(err).toEqual([
      'a.md:2:9: U+251C U+00F9 -> U+00D7 (\u00d7)',
      expect.stringMatching(/^encoding: inspect each line above before --fix\. Detection is a heuristic/),
    ]);
    expect(out.at(-1)).toBe('encoding: 1 mojibake sequence(s) in 1 file(s), 1 file(s) scanned');
  });

  it('--fix repairs the file in place, writes no BOM and exits 0', () => {
    const cwd = repo({ 'a.md': 'x \u0393\u00c7\u00f6 y \u251c\u00f9\n' });
    const { code, out } = capture(['--fix'], cwd);
    expect(code).toBe(0);
    expect(out.at(-1)).toBe('encoding: repaired 2 sequence(s)');
    const bytes = readFileSync(join(cwd, 'a.md'));
    expect(bytes[0]).not.toBe(0xef);
    expect(bytes.toString('utf8')).toBe('x \u2014 y \u00d7\n');
    expect(capture([], cwd).code).toBe(0);
  });

  it('skips binary files, fails invalid UTF-8, and scans only the paths given', () => {
    const cwd = repo({
      'bin.dat': Buffer.from([0x00, 0xc3, 0x97]),
      'bad.txt': Buffer.from([0x61, 0xff, 0x62]),
      'c.md': '\u251c\u00f9',
    });
    const all = capture([], cwd);
    expect(all.code).toBe(1);
    expect(all.err).toContain('bad.txt: not valid UTF-8');
    expect(all.err.some((l) => l.startsWith('bin.dat'))).toBe(false);
    const one = capture(['bin.dat'], cwd);
    expect(one.code).toBe(0);
    expect(one.out).toEqual(['encoding: 0 mojibake sequence(s) in 0 file(s), 0 file(s) scanned']);
  });

  it('skips a tracked symlink and never writes through it, even with --fix (hades-codex on #141)', (ctx) => {
    const outside = mkdtempSync(join(tmpdir(), 'tq-encoding-outside-'));
    try {
      const target = join(outside, 'sibling.md');
      const garbled = 'outside \u251c\u00f9\n';
      writeFileSync(target, garbled);
      const cwd = repo({ 'a.md': 'clean\n' });
      try {
        symlinkSync(target, join(cwd, 'notes.md'), 'file');
      } catch (err) {
        if (err.code === 'EPERM') return ctx.skip(); // Windows without Developer Mode cannot create symlinks
        throw err;
      }
      execFileSync('git', ['add', '-A'], { cwd });
      expect(execFileSync('git', ['ls-files'], { cwd, encoding: 'utf8' })).toContain('notes.md');
      for (const argv of [['--fix'], ['--fix', 'notes.md'], []]) {
        const { code, out } = capture(argv, cwd);
        expect(code).toBe(0);
        expect(out).toContain('notes.md: symbolic link, skipped');
        expect(readFileSync(target, 'utf8')).toBe(garbled);
      }
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it('skips a tracked file under a directory replaced by a link, even with --fix (hades-codex bfe6da5 on #141)', () => {
    const outside = mkdtempSync(join(tmpdir(), 'tq-encoding-outside-'));
    try {
      const target = join(outside, 'notes.md');
      const garbled = 'outside \u251c\u00f9\n';
      writeFileSync(target, garbled);
      const cwd = repo({ 'a.md': 'clean\n' });
      mkdirSync(join(cwd, 'docs'));
      writeFileSync(join(cwd, 'docs', 'notes.md'), 'clean\n');
      execFileSync('git', ['add', '-A'], { cwd });
      rmSync(join(cwd, 'docs'), { recursive: true });
      // 'junction' needs no Developer Mode on Windows; other systems ignore the type and make a symlink.
      symlinkSync(outside, join(cwd, 'docs'), 'junction');
      expect(execFileSync('git', ['ls-files'], { cwd, encoding: 'utf8' })).toContain('docs/notes.md');
      for (const argv of [['--fix'], ['--fix', 'docs/notes.md'], [], ['docs/notes.md']]) {
        const { code, out } = capture(argv, cwd);
        expect(code).toBe(0);
        expect(out).toContain('docs/notes.md: inside symbolic link docs, skipped');
        expect(readFileSync(target, 'utf8')).toBe(garbled);
      }
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it('exits 2 with a crash message outside a git repository', () => {
    dir = mkdtempSync(join(tmpdir(), 'tq-encoding-nogit-'));
    const result = spawnSync(process.execPath, [SCRIPT], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, GIT_CEILING_DIRECTORIES: tmpdir() },
    });
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/^encoding: crashed - /m);
  });
});
