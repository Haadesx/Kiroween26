// Finds UTF-8 text that was stored as code page 437 characters ("mojibake"), and can repair it.
// A Windows console set to cp437 turns each byte of a UTF-8 character into one cp437 character:
// U+2014 (bytes E2 80 94) becomes U+0393 U+00C7 U+00F6, and U+00D7 (C3 97) becomes U+251C U+00F9.
// (Written as code points so this file passes its own check.) This happened three times on 2026-12-02
// (#138/#139, twice on #124). Spec: .kiro/specs/encoding-guard/.
//
//   node scripts/check-encoding.mjs [--fix] [paths...]
//
// No paths: every file git tracks (plus untracked, not ignored). Exit 0 clean, 1 mojibake or invalid
// UTF-8 found, 2 the checker crashed. `--fix` replaces each sequence with the character it encodes.
// Detection is a heuristic: real cp437 text (box drawing such as U+251C U+2502) has the same shape and
// `--fix` would rewrite it, so read the reported lines before running `--fix`. A symbolic link, and
// any path under a symlinked directory, is skipped, never read or written.
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, parse, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { TextDecoder, TextEncoder } from 'node:util';

/** Index i is the cp437 character for byte 0x80 + i (from .NET Encoding.GetEncoding(437)). */
export const CP437_HIGH =
  '\u00C7\u00FC\u00E9\u00E2\u00E4\u00E0\u00E5\u00E7\u00EA\u00EB\u00E8\u00EF\u00EE\u00EC\u00C4\u00C5' +
  '\u00C9\u00E6\u00C6\u00F4\u00F6\u00F2\u00FB\u00F9\u00FF\u00D6\u00DC\u00A2\u00A3\u00A5\u20A7\u0192' +
  '\u00E1\u00ED\u00F3\u00FA\u00F1\u00D1\u00AA\u00BA\u00BF\u2310\u00AC\u00BD\u00BC\u00A1\u00AB\u00BB' +
  '\u2591\u2592\u2593\u2502\u2524\u2561\u2562\u2556\u2555\u2563\u2551\u2557\u255D\u255C\u255B\u2510' +
  '\u2514\u2534\u252C\u251C\u2500\u253C\u255E\u255F\u255A\u2554\u2569\u2566\u2560\u2550\u256C\u2567' +
  '\u2568\u2564\u2565\u2559\u2558\u2552\u2553\u256B\u256A\u2518\u250C\u2588\u2584\u258C\u2590\u2580' +
  '\u03B1\u00DF\u0393\u03C0\u03A3\u03C3\u00B5\u03C4\u03A6\u0398\u03A9\u03B4\u221E\u03C6\u03B5\u2229' +
  '\u2261\u00B1\u2265\u2264\u2320\u2321\u00F7\u2248\u00B0\u2219\u00B7\u221A\u207F\u00B2\u25A0\u00A0';

const BYTE_OF = new Map([...CP437_HIGH].map((ch, i) => [ch, 0x80 + i]));

/** The cp437 byte (0x80-0xFF) for a cp437 character, or undefined for any other character. */
export function cp437Byte(ch) {
  return BYTE_OF.get(ch);
}

/** What a cp437 console stores for `s`: UTF-8 bytes >= 0x80 become cp437 characters. */
export function garble(s) {
  let out = '';
  for (const byte of new TextEncoder().encode(s))
    out += byte < 0x80 ? String.fromCodePoint(byte) : CP437_HIGH[byte - 0x80];
  return out;
}

/** How many continuation bytes a UTF-8 lead byte needs; 0 if it is not a lead byte. */
function continuationCount(byte) {
  if (byte >= 0xc2 && byte <= 0xdf) return 1;
  if (byte >= 0xe0 && byte <= 0xef) return 2;
  if (byte >= 0xf0 && byte <= 0xf4) return 3;
  return 0;
}

/** The mojibake sequence starting at `text[i]`, or undefined. `strict` is a fatal UTF-8 decoder. */
function sequenceAt(text, i, strict) {
  const lead = cp437Byte(text[i]);
  const need = lead === undefined ? 0 : continuationCount(lead);
  if (need === 0 || i + need >= text.length) return undefined;
  const bytes = [lead];
  for (let k = 1; k <= need; k++) {
    const byte = cp437Byte(text[i + k]);
    if (byte === undefined || byte > 0xbf) return undefined;
    bytes.push(byte);
  }
  try {
    const repair = strict.decode(Uint8Array.from(bytes));
    return { index: i, length: need + 1, sequence: text.slice(i, i + need + 1), repair };
  } catch {
    return undefined; // overlong, surrogate or above U+10FFFF: not text a console produced
  }
}

/**
 * Every mojibake sequence in `text`, left to right, without overlap: a cp437 lead character followed
 * by the continuation characters its byte needs, whose bytes are valid UTF-8.
 * @returns {{ index: number, length: number, sequence: string, repair: string }[]}
 */
export function findMojibake(text) {
  const found = [];
  // ignoreBOM: each candidate is decoded alone, so EF BB BF must stay U+FEFF, not be eaten as a BOM.
  const strict = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  let i = 0;
  while (i < text.length) {
    const hit = sequenceAt(text, i, strict);
    if (hit === undefined) {
      i += 1;
    } else {
      found.push(hit);
      i += hit.length;
    }
  }
  return found;
}

/** `text` with every mojibake sequence replaced by the character it encodes; nothing else changes. */
export function repairText(text) {
  let out = '';
  let at = 0;
  for (const hit of findMojibake(text)) {
    out += text.slice(at, hit.index) + hit.repair;
    at = hit.index + hit.length;
  }
  return out + text.slice(at);
}

/** 1-based line and column (UTF-16 units) of `index` in `text`. */
export function lineColumn(text, index) {
  const before = text.slice(0, index);
  const lastBreak = before.lastIndexOf('\n');
  return { line: before.split('\n').length, column: index - lastBreak };
}

const codePoints = (s) =>
  [...s].map((c) => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`).join(' ');

function listFiles(cwd) {
  // `git` from PATH, like every other repo script (check-provenance, check-kiro): this is a developer
  // and CI tool that runs in the caller's own shell, with the same trust as the pnpm that started it.
  const out = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { // NOSONAR S4036
    cwd,
    encoding: 'utf8',
  });
  return out.split('\0').filter(Boolean);
}

/**
 * The regular files among `paths`. A symbolic link is reported and dropped: reading or writing it
 * follows the link, and git lists a tracked symlink as a path, so `--fix` could rewrite a file outside
 * the repository (#141). Missing paths and other non-files (directories) are dropped silently.
 */
function regularFiles(paths, cwd, log) {
  const files = [];
  for (const path of paths) {
    const abs = resolve(cwd, path);
    let link;
    let stat;
    try {
      link = firstLink(cwd, abs);
      stat = lstatSync(abs);
    } catch {
      continue; // listed by git but deleted on disk
    }
    if (link === abs) log(`${path}: symbolic link, skipped`);
    else if (link !== undefined) log(`${path}: inside symbolic link ${relative(cwd, link).split(sep).join('/')}, skipped`);
    else if (stat.isFile()) files.push(path);
  }
  return files;
}

/**
 * The first symbolic link (or Windows junction) on the way to `abs`, `abs` itself included, or
 * undefined. `lstatSync(abs)` alone follows links in parent directories, so a tracked `docs/notes.md`
 * under a `docs/` link let `--fix` write outside the repository (#141). The walk starts at `cwd` when
 * `abs` is inside it, and at the filesystem root otherwise. Throws if a component does not exist.
 */
function firstLink(cwd, abs) {
  const rel = relative(cwd, abs);
  const inside = rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
  let at = inside ? resolve(cwd) : parse(abs).root;
  for (const part of relative(at, abs).split(sep).filter(Boolean)) {
    at = join(at, part);
    if (lstatSync(at).isSymbolicLink()) return at;
  }
  return undefined;
}

/** Reads one file: `{ kind: 'binary' }`, `{ kind: 'invalid' }` or `{ kind: 'text', text }`. */
function readText(file, strict) {
  const bytes = readFileSync(file);
  if (bytes.includes(0)) return { kind: 'binary' };
  try {
    return { kind: 'text', text: strict.decode(bytes) };
  } catch {
    return { kind: 'invalid' };
  }
}

const CAUTION =
  'encoding: inspect each line above before --fix. Detection is a heuristic: real text made of cp437 ' +
  'characters (box drawing such as U+251C U+2502) looks the same and --fix would rewrite it (to U+00F3).';

/** Runs the check; returns the exit code. Output goes to `log` (stdout) and `error` (stderr). */
export function main(argv, { cwd = process.cwd(), log = console.log, error = console.error } = {}) {
  const fix = argv.includes('--fix');
  const paths = argv.filter((a) => a !== '--fix');
  const files = regularFiles(paths.length > 0 ? paths : listFiles(cwd), cwd, log);
  const strict = new TextDecoder('utf-8', { fatal: true });
  const report = fix ? log : error;
  let hits = 0;
  let hitFiles = 0;
  let invalid = 0;
  let scanned = 0;
  for (const path of files) {
    const read = readText(resolve(cwd, path), strict);
    if (read.kind === 'binary') continue;
    scanned++;
    if (read.kind === 'invalid') {
      error(`${path}: not valid UTF-8`);
      invalid++;
      continue;
    }
    const found = findMojibake(read.text);
    if (found.length === 0) continue;
    hits += found.length;
    hitFiles++;
    for (const hit of found) {
      const { line, column } = lineColumn(read.text, hit.index);
      report(`${path}:${line}:${column}: ${codePoints(hit.sequence)} -> ${codePoints(hit.repair)} (${hit.repair})`);
    }
    if (fix) writeFileSync(resolve(cwd, path), repairText(read.text), 'utf8');
  }
  log(`encoding: ${hits} mojibake sequence(s) in ${hitFiles} file(s), ${scanned} file(s) scanned`);
  if (fix && hits > 0) log(`encoding: repaired ${hits} sequence(s)`);
  if (!fix && hits > 0) error(CAUTION);
  if (invalid > 0) return 1;
  return hits > 0 && !fix ? 1 : 0;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (err) {
    console.error(`encoding: crashed - ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 2;
  }
}
