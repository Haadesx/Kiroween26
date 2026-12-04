// G-84, `.kiro/specs/github-action` Requirement 9: the action pins what it runs.
// Properties 9.1-9.3 (design.md "Pinned dependencies").
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { RUNS } from '../../packages/core/src/test-arbitraries.ts';

const ACTION = resolve(import.meta.dirname, '../../action.yml');

const FULL_SHA = /^[0-9a-f]{40}$/;
const RELEASE_COMMENT = /^#\s*v\d+\.\d+\.\d+\s*$/;

/**
 * Classify one `uses:` value (the text after `uses:`, comment included).
 * `pinned`: `owner/repo[/path]@<40 lowercase hex>` with a `# vX.Y.Z` comment.
 * `no-release-comment`: pinned SHA without that comment. `not-pinned`: anything else.
 */
export function pinOf(value) {
  const hash = value.indexOf('#');
  const ref = (hash === -1 ? value : value.slice(0, hash)).trim();
  const comment = hash === -1 ? '' : value.slice(hash).trim();
  const at = ref.lastIndexOf('@');
  if (at <= 0 || !/^[\w.-]+\/[\w./-]+$/.test(ref.slice(0, at))) return 'not-pinned';
  if (!FULL_SHA.test(ref.slice(at + 1))) return 'not-pinned';
  return RELEASE_COMMENT.test(comment) ? 'pinned' : 'no-release-comment';
}

/**
 * The part of one shell line that bash runs: everything before the first `#` that starts a word
 * outside single or double quotes. A `#` inside a word (`x#y`) or inside quotes is kept.
 */
export function shellCode(line) {
  let quote = '';
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === '\\' && quote === '"') i++;
      else if (ch === quote) quote = '';
    } else if (ch === '\\') i++;
    else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '#' && (i === 0 || /\s/.test(line[i - 1]))) return line.slice(0, i);
  }
  return line;
}

/** Every `uses:` line and every `npm install` line in a composite action's text, with line numbers. */
export function scanAction(text) {
  const uses = [];
  const npmInstalls = [];
  text.split(/\r?\n/).forEach((line, i) => {
    const m = /^\s*(?:-\s+)?uses:\s*(.*)$/.exec(line);
    if (m) uses.push({ line: i + 1, value: m[1] ?? '' });
    const code = shellCode(line);
    if (/\bnpm\s+(?:install|i)\b/.test(code)) npmInstalls.push({ line: i + 1, text: line.trim(), code });
  });
  return { uses, npmInstalls };
}

const hexChar = fc.constantFrom(...'0123456789abcdef');
const hex = (min, max) => fc.string({ unit: hexChar, minLength: min, maxLength: max });
const release = fc.tuple(fc.nat(30), fc.nat(30), fc.nat(30)).map(([a, b, c]) => `# v${a}.${b}.${c}`);
const repo = fc.constantFrom('actions/setup-node', 'actions/upload-artifact', 'owner/repo/sub-action');

describe('Property 9.1: pin shape', () => {
  it('a 40-character lowercase hex SHA is pinned', () => {
    fc.assert(
      fc.property(repo, hex(40, 40), release, (r, sha, c) => {
        expect(pinOf(`${r}@${sha} ${c}`)).toBe('pinned');
      }),
      RUNS,
    );
  });

  it('abbreviated, over-long and uppercase SHAs are not pinned', () => {
    const shortSha = hex(7, 39);
    const longSha = hex(41, 64);
    const upperSha = hex(40, 40)
      .filter((s) => /[a-f]/.test(s))
      .map((s) => s.toUpperCase());
    fc.assert(
      fc.property(repo, fc.oneof(shortSha, longSha, upperSha), release, (r, ref, c) => {
        expect(pinOf(`${r}@${ref} ${c}`)).toBe('not-pinned');
      }),
      RUNS,
    );
  });

  it('tags, branches and expressions are not pinned', () => {
    for (const ref of ['v4', 'v4.4.0', 'main', 'master', '${{ inputs.ref }}', ''])
      expect(pinOf(`actions/setup-node@${ref} # v4.4.0`)).toBe('not-pinned');
    expect(pinOf('actions/setup-node # v4.4.0')).toBe('not-pinned');
    expect(pinOf(`@${'a'.repeat(40)} # v4.4.0`)).toBe('not-pinned');
  });
});

describe('Property 9.2: release comment', () => {
  it('a pinned SHA needs a # vX.Y.Z comment', () => {
    const bad = fc.constantFrom('', '# v4', '# latest', '# 4.4.0', '# v4.4', '#');
    fc.assert(
      fc.property(repo, hex(40, 40), bad, (r, sha, c) => {
        expect(pinOf(`${r}@${sha} ${c}`.trim())).toBe('no-release-comment');
      }),
      RUNS,
    );
  });
});

/** True when the shell code of an npm install line passes `--ignore-scripts` as its own word. */
export function ignoresScripts(code) {
  return /(^|\s)--ignore-scripts(\s|$)/.test(code);
}

describe('Property 9.3: shell comments do not count', () => {
  it('rejects --ignore-scripts that only appears in a trailing comment (Codex, #193)', () => {
    const line = '        npm install --global "pnpm@$TQ_PNPM_VERSION" # --ignore-scripts';
    const s = scanAction(line);
    expect(s.npmInstalls).toHaveLength(1);
    expect(ignoresScripts(s.npmInstalls[0].code)).toBe(false);
  });

  it('a comment-only line is not an npm install', () => {
    expect(scanAction('  # npm install --ignore-scripts x').npmInstalls).toEqual([]);
  });

  it('keeps # inside quotes and inside words', () => {
    expect(shellCode('echo "a # b" --ignore-scripts')).toBe('echo "a # b" --ignore-scripts');
    expect(shellCode("echo 'a # b' x#y z")).toBe("echo 'a # b' x#y z");
    expect(shellCode('echo \\# kept # cut')).toBe('echo \\# kept ');
  });

  it('for any install line, the option counts only before an unquoted word-start #', () => {
    const word = fc.constantFrom('--global', '"pnpm@1"', 'x#y', "'a # b'", '-g', 'pkg');
    fc.assert(
      fc.property(fc.array(word, { maxLength: 4 }), fc.array(word, { maxLength: 4 }), fc.boolean(), (pre, post, inCode) => {
        const code = ['npm', 'install', ...pre, ...(inCode ? ['--ignore-scripts'] : [])].join(' ');
        const line = `${code} # ${inCode ? '' : '--ignore-scripts '}${post.join(' ')}`;
        const [n] = scanAction(line).npmInstalls;
        expect(n).toBeDefined();
        expect(ignoresScripts(n.code)).toBe(inCode);
      }),
      RUNS,
    );
  });
});

describe('Property 9.3: action.yml', () => {
  const text = readFileSync(ACTION, 'utf8');
  const { uses, npmInstalls } = scanAction(text);

  it('has uses: steps to check (an empty scan cannot pass)', () => {
    expect(uses.length).toBeGreaterThan(0);
  });

  it('pins every uses: step to a commit SHA with a release comment', () => {
    const bad = uses.filter((u) => pinOf(u.value) !== 'pinned').map((u) => `action.yml:${u.line} ${u.value}`);
    expect(bad).toEqual([]);
  });

  it('installs with npm only with --ignore-scripts', () => {
    expect(npmInstalls.length).toBeGreaterThan(0);
    const bad = npmInstalls
      .filter((n) => !ignoresScripts(n.code))
      .map((n) => `action.yml:${n.line} ${n.text}`);
    expect(bad).toEqual([]);
  });

  it('the scan finds uses: and npm lines in the forms action.yml writes them', () => {
    const sample = [
      '    - uses: a/b@v1',
      '      uses: c/d@v2 # x',
      '        npm install --global "pnpm@1"',
      '  # uses nothing',
    ].join('\n');
    const s = scanAction(sample);
    expect(s.uses.map((u) => u.line)).toEqual([1, 2]);
    expect(s.npmInstalls.map((n) => n.line)).toEqual([3]);
  });
});
