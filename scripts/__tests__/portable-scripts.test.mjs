// @vitest-environment node
// Spec: .kiro/specs/portable-scripts/ (Properties 1-5 of design.md).
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import { NUM_RUNS } from '../../packages/core/src/test-arbitraries.ts';
import { main, parseArgs, resolveLaunch } from '../with-env.mjs';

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

  it('Property 6: names that are special on a plain object stay own properties', () => {
    for (const key of ['__proto__', 'constructor', 'toString', 'hasOwnProperty']) {
      const got = parseArgs([`${key}=sentinel`, '--', 'node']);
      expect(Object.hasOwn(got.env, key)).toBe(true);
      expect(Object.getOwnPropertyDescriptor(got.env, key)?.value).toBe('sentinel');
      expect(Object.keys(got.env)).toEqual([key]);
    }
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
    // __proto__ must reach the child as a variable, not vanish into the prototype chain (Property 6).
    const proto = spawnSync('node', [SCRIPT, '__proto__=sentinel', '--', 'node', '-e', 'process.stdout.write(Object.entries(process.env).filter(([k]) => k === "__proto__").join())'], { cwd, encoding: 'utf8' });
    expect(proto.stdout).toBe('__proto__,sentinel');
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

describe('launching without a shell (Requirement 2.4, Property 7)', () => {
  const dirs = [];
  afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });
  const awkward = ['two words', 'say "hi"', '100%', '', 'a=b c', '--', '\u4e2d \u6587', 'C:\\Temp\\Patrol Files\\', 'C:\\Temp\\Patrol Files\\\\', '"x\\" y'];

  it('runs anything but pnpm directly, with the argv untouched, on every platform', () => {
    for (const platform of ['win32', 'linux', 'darwin']) {
      expect(resolveLaunch('node', awkward, { platform, env: {} })).toEqual({ file: 'node', args: awkward, shell: false });
    }
    expect(resolveLaunch('pnpm', awkward, { platform: 'linux', env: {} })).toEqual({ file: 'pnpm', args: awkward, shell: false });
  });

  it("on Windows, runs pnpm as node + pnpm's own script, and a literal argument with spaces survives", () => {
    const dir = mkdtempSync(join(tmpdir(), 'with-env-pnpm-'));
    dirs.push(dir);
    const fake = join(dir, 'pnpm.cjs');
    writeFileSync(fake, 'process.stdout.write(JSON.stringify(process.argv.slice(2)));\n');
    const launch = resolveLaunch('pnpm', awkward, { platform: 'win32', env: { npm_execpath: fake }, execPath: process.execPath });
    expect(launch.shell).toBe(false);
    expect(launch.args).toEqual([fake, ...awkward]);
    // the same spawnSync call main() makes, so the arguments really cross a process boundary
    const r = spawnSync(launch.file, launch.args, { encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual(awkward);
  });

  it("on Windows without pnpm's script, returns an error, never a shell command", () => {
    for (const env of [{}, { npm_execpath: 'C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js' }]) {
      const launch = resolveLaunch('pnpm', ['run', 'C:\\Temp\\Patrol Files\\', 'next'], { platform: 'win32', env });
      expect(launch).toEqual({ error: expect.stringContaining('pnpm run <script>') });
      expect(launch).not.toHaveProperty('file');
      expect(launch).not.toHaveProperty('shell');
    }
  });

  it('main exits 1 with the message and starts nothing when pnpm has no script on Windows', () => {
    const err = [];
    const write = process.stderr.write;
    process.stderr.write = (chunk) => (err.push(String(chunk)), true);
    try {
      expect(main(['--', 'pnpm', 'run', 'C:\\Temp\\Patrol Files\\'], { platform: 'win32', env: {} })).toBe(1);
    } finally {
      process.stderr.write = write;
    }
    expect(err.join('')).toMatch(/with-env: cannot run "pnpm": .*pnpm run <script>/);
  });
});

describe('package.json scripts (Requirement 1)', () => {
  const files = execFileSync('git', ['ls-files', '*package.json'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
  // An empty value (`CI= pnpm ...`) is a valid POSIX assignment and breaks cmd.exe just the same.
  const POSIX_PREFIX = /(^|&&|;|\|)\s*([A-Za-z_][A-Za-z0-9_]*)=/;

  it('the guard recognises empty and non-empty prefixes at every position, and not flags', () => {
    for (const cmd of ['CI=1 pnpm x', 'CI= pnpm --version', 'a && CI= b', 'a; B=2 c', 'a | D= c', '  E=1 x']) expect(POSIX_PREFIX.test(cmd), cmd).toBe(true);
    for (const cmd of ['pnpm x', 'node scripts/with-env.mjs CI=1 -- pnpm x', 'tsc --outDir=dist', 'vite --mode=prod && node a=b.js']) expect(POSIX_PREFIX.test(cmd), cmd).toBe(false);
  });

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
