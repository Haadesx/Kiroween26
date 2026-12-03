// @vitest-environment node
// Spec: .kiro/specs/line-endings/ (Properties 1-4 of design.md, #48). The root .gitattributes must keep
// a Windows clone (core.autocrlf=true, Git for Windows' default) LF, so check:contracts passes in it.
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import fc from 'fast-check';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { NUM_RUNS } from '../../packages/core/src/test-arbitraries.ts';

const ROOT = resolve(import.meta.dirname, '..', '..');
const ATTRIBUTES = join(ROOT, '.gitattributes');
/** Fixed so every run checks the same paths; set FC_SEED to explore others. */
const SEED = process.env.FC_SEED === undefined ? 20261202 : Number(process.env.FC_SEED);
const CONTRACT_FILES = [
  'packages/core/src/types.ts',
  '.orchestra/contracts.sha',
  'docs/KIRO_BRIEF.md',
  'scripts/check-contracts.mjs',
];
const TEXT_EXTENSIONS = [
  'ts',
  'tsx',
  'md',
  'json',
  'jsonc',
  'mjs',
  'js',
  'html',
  'css',
  'yml',
  'yaml',
  'sh',
  'sha',
  'kiro',
  'txt',
];
const BINARY_EXTENSIONS = ['png', 'gif', 'jpg', 'jpeg', 'ico', 'webp', 'woff', 'woff2'];

const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8' });
const quiet = ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'core.autocrlf=false'];

/** A new repository under `dir` holding the working-tree .gitattributes (when there is one). */
function repoWithAttributes(dir) {
  mkdirSync(dir, { recursive: true });
  git(['init', '-q'], dir);
  if (existsSync(ATTRIBUTES)) copyFileSync(ATTRIBUTES, join(dir, '.gitattributes'));
  return dir;
}

/** `git check-attr` for many paths in one process: Map(path -> { attribute: value }). */
function checkAttr(cwd, paths, attributes) {
  // core.ignorecase=false: match patterns the way a Linux clone does (Windows repos default to true).
  const out = execFileSync('git', ['-c', 'core.ignorecase=false', 'check-attr', '--stdin', '-z', ...attributes], {
    cwd,
    input: paths.join('\0') + '\0',
    encoding: 'utf8',
  });
  const fields = out.split('\0');
  const result = new Map();
  for (let i = 0; i + 2 < fields.length; i += 3) {
    const [path, attribute, value] = fields.slice(i, i + 3);
    result.set(path, { ...result.get(path), [attribute]: value });
  }
  return result;
}

const segment = fc.stringMatching(/^[a-z0-9_-]{1,8}$/);
const dirs = fc.array(segment, { maxLength: 3 });
const randomCase = (s) =>
  fc
    .array(fc.boolean(), { minLength: s.length, maxLength: s.length })
    .map((up) => [...s].map((c, i) => (up[i] ? c.toUpperCase() : c)).join(''));
const textExtension = fc.oneof(
  fc.constantFrom(...TEXT_EXTENSIONS),
  fc.stringMatching(/^[a-z]{1,5}$/).filter((e) => !BINARY_EXTENSIONS.includes(e)),
);
const binaryExtension = fc.constantFrom(...BINARY_EXTENSIONS).chain(randomCase);
const pathWith = (extension) =>
  fc.tuple(dirs, segment, extension).map(([d, name, ext]) => [...d, `${name}.${ext}`].join('/'));
const sample = (arb) => [...new Set(fc.sample(arb, { numRuns: NUM_RUNS, seed: SEED }))];

describe('line-endings (.gitattributes, #48)', () => {
  let dir;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'tq-eol-'));
  });
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('Property 1: a core.autocrlf=true clone keeps types.ts LF and passes check-contracts', () => {
    const src = repoWithAttributes(join(dir, 'src'));
    for (const file of CONTRACT_FILES) {
      mkdirSync(join(src, dirname(file)), { recursive: true });
      // The blob in the index, so a CRLF working copy of this checkout cannot hide the problem.
      writeFileSync(join(src, file), execFileSync('git', ['show', `:${file}`], { cwd: ROOT }));
    }
    git([...quiet, 'add', '-A'], src);
    git([...quiet, 'commit', '-q', '-m', 'contracts'], src);
    const clone = join(dir, 'clone');
    git(['clone', '-q', '-c', 'core.autocrlf=true', src, clone], dir);

    expect(readFileSync(join(clone, 'packages/core/src/types.ts')).includes(0x0d)).toBe(false);
    const result = spawnSync(process.execPath, ['scripts/check-contracts.mjs'], { cwd: clone, encoding: 'utf8' });
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('contracts OK');
    expect(result.stdout).toContain('docs/KIRO_BRIEF.md contract block OK');
  });

  it('Property 2: any text path resolves to text=auto and eol=lf', () => {
    const cwd = repoWithAttributes(join(dir, 'attr-text'));
    const paths = sample(pathWith(textExtension));
    expect(paths.length).toBeGreaterThan(NUM_RUNS / 2);
    const attrs = checkAttr(cwd, paths, ['text', 'eol']);
    const wrong = paths.filter((p) => attrs.get(p)?.text !== 'auto' || attrs.get(p)?.eol !== 'lf');
    expect(wrong.map((p) => `${p} ${JSON.stringify(attrs.get(p))}`)).toEqual([]);
  });

  it('Property 3: any image or font path is binary, whatever the case of its extension', () => {
    const cwd = repoWithAttributes(join(dir, 'attr-binary'));
    const paths = sample(pathWith(binaryExtension));
    expect(paths.length).toBeGreaterThan(NUM_RUNS / 2);
    const attrs = checkAttr(cwd, paths, ['binary', 'text', 'diff']);
    const wrong = paths.filter((p) => attrs.get(p)?.binary !== 'set' || attrs.get(p)?.text !== 'unset');
    expect(wrong.map((p) => `${p} ${JSON.stringify(attrs.get(p))}`)).toEqual([]);
  });

  it('Property 4: no tracked text file has CRLF or mixed line endings in the index', () => {
    const lines = git(['ls-files', '--eol', '-z'], ROOT).split('\0').filter(Boolean);
    expect(lines.length).toBeGreaterThan(100);
    const bad = lines.filter((l) => !/^i\/(lf|none|-text) /.test(l));
    expect(bad).toEqual([]);
  });
});
