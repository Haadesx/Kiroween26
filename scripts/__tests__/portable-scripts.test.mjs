// @vitest-environment node
// Spec: .kiro/specs/portable-scripts/ (Properties 1-5 of design.md).
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import { NUM_RUNS } from '../../packages/core/src/test-arbitraries.ts';
import { parseArgs } from '../with-env.mjs';

const run = { numRuns: NUM_RUNS };
const root = resolve(import.meta.dirname, '..', '..');
const SCRIPT = resolve(root, 'scripts', 'with-env.mjs');
const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const name = fc.stringMatching(/^[A-Za-z_][A-Za-z0-9_]{0,8}$/);
// '=' is common in a value (a URL query, base64), so the generator weights it.
const value = fc.array(fc.constantFrom('=', '=', 'a', 'Z', '9', ' ', '\u00e9', '\u4e2d', '-'), { maxLength: 12 }).map((cs) => cs.join(''));

describe('parseArgs (Requirement 2)', () => {
  it('Property 1: a rendered argv parses back to the same pairs and command', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(name, value), { maxLength: 5 }), fc.string({ minLength: 1, maxLength: 8 }).filter((s) => s !== '--'), fc.array(fc.string({ maxLength: 8 }), { maxLength: 3 }), (pairs, command, args) => {
        const argv = [...pairs.map(([k, v]) => `${k}=${v}`), '--', command, ...args];
        const got = parseArgs(argv);
        expect(got.command).toBe(command);
        expect(got.args).toEqual(args);
        // a later duplicate wins, as in a shell
        expect(got.env).toEqual(Object.fromEntries(pairs));
      }),
      run,
    );
  });

  it('Property 2: malformed input throws and names the offending argument', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 8 }).filter((s) => !s.includes('=') && s !== '--'), (bad) => {
        expect(() => parseArgs([bad, '--', 'node'])).toThrow(bad);
      }),
      run,
    );
    for (const bad of ['1A=x', 'A-B=x', '=x', 'A B=x']) expect(() => parseArgs([bad, '--', 'node'])).toThrow(bad);
    expect(() => parseArgs(['A=1', 'node'])).toThrow(/--/);
    expect(() => parseArgs(['A=1', '--'])).toThrow(/command/i);
    expect(() => parseArgs([])).toThrow();
  });
});

describe('with-env process (Requirement 2)', () => {
  const dirs = [];
  afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });
  const probe = () => {
    const dir = mkdtempSync(join(tmpdir(), 'with-env-'));
    dirs.push(dir);
    writeFileSync(join(dir, 'probe.mjs'), 'process.stdout.write(`${process.env.PROBE_A}|${process.env.PROBE_B}`); process.exit(Number(process.env.PROBE_EXIT ?? 0));\n');
    return dir;
  };

  it('Property 3: the child sees the variables and its exit status comes back', () => {
    const cwd = probe();
    const ok = spawnSync('node', [SCRIPT, 'PROBE_A=1', 'PROBE_B=x=y z', '--', 'node', 'probe.mjs'], { cwd, encoding: 'utf8' });
    expect(ok.stdout).toBe('1|x=y z');
    expect(ok.status).toBe(0);
    const seven = spawnSync('node', [SCRIPT, 'PROBE_EXIT=7', '--', 'node', 'probe.mjs'], { cwd, encoding: 'utf8' });
    expect(seven.status).toBe(7);
  });

  it('exits 2 and runs nothing on a malformed call; exits 1 when the command cannot start', () => {
    const cwd = probe();
    const bad = spawnSync('node', [SCRIPT, 'NOEQUALS', '--', 'node', 'probe.mjs'], { cwd, encoding: 'utf8' });
    expect(bad.status).toBe(2);
    expect(bad.stdout).toBe('');
    expect(bad.stderr).toContain('NOEQUALS');
    const missing = spawnSync('node', [SCRIPT, 'A=1', '--', 'definitely-not-a-command-xyz'], { cwd, encoding: 'utf8' });
    expect(missing.status).not.toBe(0);
  });
});

describe('package.json scripts (Requirement 1)', () => {
  const files = execFileSync('git', ['ls-files', '*package.json'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
  const POSIX_PREFIX = /(^|&&|;|\|)\s*([A-Za-z_][A-Za-z0-9_]*)=\S/;

  it('Property 4: no tracked package.json script starts a command with NAME=value', () => {
    expect(files.length).toBeGreaterThan(3);
    const hits = [];
    for (const f of files) {
      const scripts = JSON.parse(readFileSync(resolve(root, f), 'utf8')).scripts ?? {};
      for (const [key, cmd] of Object.entries(scripts)) {
        const m = POSIX_PREFIX.exec(cmd);
        if (m) hits.push(`${f}: "${key}" has POSIX env prefix ${m[2]}=`);
      }
    }
    expect(hits).toEqual([]);
  });

  it('Property 5: root test:e2e sets CI=1 through with-env', () => {
    const scripts = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')).scripts;
    expect(scripts['test:e2e']).toMatch(/^node scripts\/with-env\.mjs CI=1 -- pnpm /);
    expect(NAME.test('CI')).toBe(true);
  });
});
