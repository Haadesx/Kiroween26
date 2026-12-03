// CLI contract (G-21): exit codes 0/1/2, base-path resolution, replay diffing and codegen output.
// Every command runs against an injected Engine, so no browser and no fixtures are needed here.
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import type { TaskSpec, Trace } from '@tabquest/core';
import { generateSpec } from '@tabquest/explorer';
import { runCli } from './cli.js';
import type { Engine } from './engine.js';
import type { CommandContext } from './commands.js';

const sampleUrl = new URL('../../../traces/sample/cursed.sample.trace.json', import.meta.url);
const taskUrl = new URL('../../../tasks/cursed-checkout.task.json', import.meta.url);
// `.pathname` is '/D:/...' on Windows; the CLI takes a filesystem path, so convert the URL.
const samplePath = fileURLToPath(sampleUrl);
const taskPath = fileURLToPath(taskUrl);

async function readSample(): Promise<Trace> {
  return JSON.parse(await readFile(sampleUrl, 'utf8')) as Trace;
}

const tempDirs: string[] = [];

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'tabquest-cli-'));
  tempDirs.push(dir);
  return dir;
}

afterAll(async () => {
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

interface Harness {
  out: string;
  err: string;
  code: number;
  /** Tasks the engine was asked to explore, in order. */
  explored: TaskSpec[];
  /** Paths passed to writeTrace. */
  written: string[];
}

interface FakeEngineOptions {
  trace?: Trace;
  /** Replace the trace per call, e.g. to drop an edge for the replay diff. */
  onExplore?: (trace: Trace) => Trace;
  fail?: Error;
}

async function run(argv: string[], options: FakeEngineOptions = {}): Promise<Harness> {
  const sample = options.trace ?? (await readSample());
  const explored: TaskSpec[] = [];
  const written: string[] = [];
  const engine: Engine = {
    async explore(task) {
      explored.push(task);
      if (options.fail !== undefined) throw options.fail;
      return options.onExplore === undefined ? sample : options.onExplore(structuredClone(sample));
    },
    async writeTrace(trace, path) {
      written.push(path);
      await writeFile(path, `${JSON.stringify(trace, null, 2)}\n`, 'utf8');
    },
  };
  const chunks = { out: [] as string[], err: [] as string[] };
  const context: CommandContext = {
    engine,
    io: { out: (text) => chunks.out.push(text), err: (text) => chunks.err.push(text) },
    cwd: await tempDir(),
    env: {},
  };
  const code = await runCli(argv, context);
  return { code, explored, written, out: chunks.out.join(''), err: chunks.err.join('') };
}

describe('exit codes', () => {
  it('exits 1 when the audit found a trap or a blocked goal', async () => {
    const result = await run(['explore', taskPath]);
    expect(result.code).toBe(1);
    expect(result.err).toContain('trap in dialog "Join the Coven"');
    expect(result.err).toContain('blocked');
  });

  it('exits 0 when there are no blocking findings', async () => {
    const clean = await readSample();
    clean.findings = clean.findings.filter(
      (finding) => finding.kind === 'completed' || finding.kind === 'intentional-loop',
    );
    const result = await run(['explore', taskPath], { trace: clean });
    expect(result.code).toBe(0);
    expect(result.err).toContain('findings: none');
  });

  it('exits 3 and prints INCONCLUSIVE when the run was truncated with no blocking finding', async () => {
    const truncated = await readSample();
    truncated.findings = truncated.findings.filter((finding) => finding.kind === 'completed');
    truncated.stats.truncated = true;
    const result = await run(['explore', taskPath], { trace: truncated });
    expect(result.code).toBe(3);
    expect(result.err).toContain('INCONCLUSIVE');
    expect(result.err).toContain('truncated');
  });

  it('exits 1, not 3, when a truncated run already found a trap', async () => {
    const truncated = await readSample();
    truncated.stats.truncated = true;
    const result = await run(['explore', taskPath], { trace: truncated });
    expect(result.code).toBe(1);
    expect(result.err).not.toContain('INCONCLUSIVE');
  });

  it('exits 2 on a crash, with the engine error in the message', async () => {
    const result = await run(['explore', taskPath], { fail: new Error('browser exploded') });
    expect(result.code).toBe(2);
    expect(result.err).toContain('explore failed: browser exploded');
  });

  it('exits 2 on usage errors', async () => {
    expect((await run([])).code).toBe(2);
    expect((await run(['summon'])).code).toBe(2);
    expect((await run(['explore'])).code).toBe(2);
    expect((await run(['explore', taskPath, '--nope'])).code).toBe(2);
    expect((await run(['explore', taskPath, '--out'])).code).toBe(2);
    // A flag is never a value: `--out --headed` must not create a trace called "--headed".
    expect((await run(['explore', taskPath, '--out', '--headed'])).code).toBe(2);
    expect((await run(['codegen', samplePath, '--out', '--help'])).code).toBe(2);
    expect((await run(['codegen', samplePath])).code).toBe(2);
    expect((await run(['replay', 'does-not-exist.trace.json'])).code).toBe(2);
  });

  it('exits 0 and prints usage for --help on every command', async () => {
    for (const argv of [
      ['--help'],
      ['-h'],
      ['help'],
      ['explore', '--help'],
      ['replay', '--help'],
      ['codegen', '--help'],
    ]) {
      const result = await run(argv);
      expect(result.code, argv.join(' ')).toBe(0);
      expect(result.out, argv.join(' ')).toContain('Usage:');
    }
  });
});

describe('explore', () => {
  it('resolves the task startUrl under the base path and hands the engine an absolute URL', async () => {
    const result = await run(['explore', taskPath, '--base-url', 'http://localhost:4173/Kiroween26/fixtures/']);
    expect(result.code).toBe(1);
    expect(result.explored).toHaveLength(1);
    expect(result.explored[0]?.startUrl).toBe('http://localhost:4173/Kiroween26/fixtures/cursed-checkout/');
  });

  it('accepts --base (the documented name) as well as --base-url', async () => {
    const short = await run(['explore', taskPath, '--base', 'http://localhost:4173/Kiroween26/fixtures/']);
    expect(short.explored[0]?.startUrl).toBe('http://localhost:4173/Kiroween26/fixtures/cursed-checkout/');
  });

  it('defaults to the local fixture server and honours TABQUEST_BASE_URL', async () => {
    const fallback = await run(['explore', taskPath]);
    expect(fallback.explored[0]?.startUrl).toBe('http://localhost:4173/cursed-checkout/');

    const engine: Engine = {
      async explore(task) {
        expect(task.startUrl).toBe('http://env.test/base/cursed-checkout/');
        return readSample();
      },
      async writeTrace() {},
    };
    const chunks = { out: [] as string[], err: [] as string[] };
    const code = await runCli(['explore', taskPath], {
      engine,
      io: { out: (text) => chunks.out.push(text), err: (text) => chunks.err.push(text) },
      cwd: await tempDir(),
      env: { TABQUEST_BASE_URL: 'http://env.test/base/' },
    });
    expect(code).toBe(1);
  });

  it('writes the trace to --out, keeping the repo-relative startUrl for portability', async () => {
    const dir = await tempDir();
    const out = join(dir, 'nested', 'trace.json');
    const result = await run(['explore', taskPath, '--out', out]);
    expect(result.code).toBe(1);
    expect(result.written).toEqual([out]);
    const written = JSON.parse(await readFile(out, 'utf8')) as Trace;
    expect(written.task.startUrl).toBe('/cursed-checkout/');
    expect(written.findings.length).toBe(2);
  });

  it('prints the trace to stdout when --out is omitted', async () => {
    const result = await run(['explore', taskPath]);
    const trace = JSON.parse(result.out) as Trace;
    expect(trace.schema).toBe('tabquest.trace/v1');
  });

  it('exits 2 for a file that is not a task', async () => {
    const result = await run(['explore', samplePath]);
    expect(result.code).toBe(2);
    expect(result.err).toContain('is not a task');
  });
});

describe('replay', () => {
  const cleanTrace = async (): Promise<Trace> => {
    const trace = await readSample();
    trace.findings = [trace.findings[0]!].map((finding) => ({ ...finding, kind: 'intentional-loop' as const }));
    return trace;
  };

  it('ignores timing fields: recordedAt, stats.ms and steps[].t', async () => {
    const recorded = await cleanTrace();
    recorded.recordedAt = '2020-01-01T00:00:00.000Z';
    recorded.stats.ms = 1;
    for (const step of recorded.steps) step.t = 1;
    const dir = await tempDir();
    const path = join(dir, 'recorded.trace.json');
    await writeFile(path, JSON.stringify(recorded), 'utf8');

    const result = await run(['replay', path, '--fail-on-diff'], { trace: recorded });
    expect(result.code).toBe(0);
    expect(result.out).toContain('identical');
    expect(result.out).not.toContain('DIFFERENT');
  });

  it('catches a changed edge and exits 1 only with --fail-on-diff', async () => {
    const fresh = await cleanTrace();
    const recorded = structuredClone(fresh);
    recorded.edges = recorded.edges.filter((edge) => !(edge.from === '5061ba0a#5' && edge.key === 'Enter'));
    const dir = await tempDir();
    const path = join(dir, 'recorded.trace.json');
    await writeFile(path, `${JSON.stringify(recorded, null, 2)}\n`, 'utf8');

    const diffed = await run(['replay', path, '--fail-on-diff'], { trace: fresh });
    expect(diffed.code).toBe(1);
    expect(diffed.out).toContain('DIFFERENT');
    expect(diffed.out).toContain('+ 5061ba0a#5 --Enter--> 5544bfb9#0');

    const reportedOnly = await run(['replay', path], { trace: fresh });
    expect(reportedOnly.code).toBe(0);
    expect(reportedOnly.out).toContain('DIFFERENT');
  });

  it('reports a changed node set and a changed finding', async () => {
    const fresh = await cleanTrace();
    const recorded = structuredClone(fresh);
    delete recorded.nodes['5544bfb9#1'];
    recorded.findings[0]!.explanation = 'Something else entirely.';
    const dir = await tempDir();
    const path = join(dir, 'recorded.trace.json');
    await writeFile(path, `${JSON.stringify(recorded, null, 2)}\n`, 'utf8');

    const result = await run(['replay', path], { trace: fresh });
    expect(result.out).toContain('+ 5544bfb9#1');
    expect(result.out).toContain('- intentional-loop: Something else entirely.');
    expect(result.out).toContain('DIFFERENT');
  });

  it('exits 1 when the fresh run finds a trap, even with identical traces', async () => {
    const sample = await readSample();
    const dir = await tempDir();
    const path = join(dir, 'recorded.trace.json');
    await writeFile(path, `${JSON.stringify(sample, null, 2)}\n`, 'utf8');

    const result = await run(['replay', path], { trace: sample });
    expect(result.code).toBe(1);
    expect(result.out).toContain('identical');
  });

  it('replays a directory of traces in a stable order', async () => {
    const dir = await tempDir();
    const trace = await cleanTrace();
    await writeFile(join(dir, 'b.trace.json'), JSON.stringify(trace), 'utf8');
    await writeFile(join(dir, 'a.trace.json'), JSON.stringify(trace), 'utf8');
    await writeFile(join(dir, 'notes.json'), '{}', 'utf8');

    const result = await run(['replay', dir], { trace });
    expect(result.code).toBe(0);
    expect(result.out.indexOf('a.trace.json')).toBeLessThan(result.out.indexOf('b.trace.json'));
    expect(result.out).toContain('2 traces replayed · all identical');
  });
});

describe('replay --diff-only', () => {
  async function writeRecorded(trace: Trace): Promise<string> {
    const path = join(await tempDir(), 'recorded.trace.json');
    await writeFile(path, `${JSON.stringify(trace, null, 2)}\n`, 'utf8');
    return path;
  }
  const withoutEnterEdge = (trace: Trace): Trace => {
    const recorded = structuredClone(trace);
    recorded.edges = recorded.edges.filter((edge) => !(edge.from === '5061ba0a#5' && edge.key === 'Enter'));
    return recorded;
  };

  it('exits 0 for an identical trace whose fresh run has a trap', async () => {
    const sample = await readSample();
    const path = await writeRecorded(sample);

    const result = await run(['replay', path, '--diff-only'], { trace: sample });
    expect(result.code).toBe(0);
    expect(result.out).toContain('identical');
    expect(result.out).toContain('findings: 2 recorded, 2 fresh');
  });

  it('exits 1 for a trace that differs from its fresh run', async () => {
    const fresh = await readSample();
    const path = await writeRecorded(withoutEnterEdge(fresh));

    const result = await run(['replay', path, '--diff-only'], { trace: fresh });
    expect(result.code).toBe(1);
    expect(result.out).toContain('DIFFERENT');
  });

  it('exits 3 for an identical trace whose fresh run was truncated', async () => {
    const truncated = await readSample();
    truncated.findings = truncated.findings.filter((finding) => finding.kind === 'completed');
    truncated.stats.truncated = true;
    const path = await writeRecorded(truncated);

    const result = await run(['replay', path, '--diff-only'], { trace: truncated });
    expect(result.code).toBe(3);
    expect(result.out).toContain('INCONCLUSIVE');
  });

  it('exits 3 for an identical truncated trace that still has its trap and blocked findings', async () => {
    const truncated = await readSample();
    truncated.stats.truncated = true;
    const path = await writeRecorded(truncated);

    const result = await run(['replay', path, '--diff-only'], { trace: truncated });
    expect(result.code).toBe(3);
    expect(result.out).toContain('INCONCLUSIVE');
  });

  it('exits 1, not 3, when a truncated fresh run also differs', async () => {
    const truncated = await readSample();
    truncated.findings = truncated.findings.filter((finding) => finding.kind === 'completed');
    truncated.stats.truncated = true;
    const path = await writeRecorded(withoutEnterEdge(truncated));

    const result = await run(['replay', path, '--diff-only'], { trace: truncated });
    expect(result.code).toBe(1);
  });

  it('wins over --fail-on-diff: an identical trap trace still exits 0', async () => {
    const sample = await readSample();
    const path = await writeRecorded(sample);

    const result = await run(['replay', path, '--fail-on-diff', '--diff-only'], { trace: sample });
    expect(result.code).toBe(0);
  });

  it('keeps the exit-1-on-a-fresh-trap behaviour when the flag is absent', async () => {
    const sample = await readSample();
    const path = await writeRecorded(sample);

    const result = await run(['replay', path], { trace: sample });
    expect(result.code).toBe(1);
  });
});

describe('codegen', () => {
  it('writes <task-id>.spec.ts byte-stable across runs', async () => {
    const first = await run(['codegen', samplePath, '--out', join(await tempDir(), 'tests')]);
    expect(first.code).toBe(0);
    const second = await run(['codegen', samplePath, '--out', join(await tempDir(), 'tests')]);
    expect(second.code).toBe(0);

    const file = first.out.trim().replace('wrote ', '');
    expect(file.endsWith(join('tests', 'cursed-checkout.spec.ts'))).toBe(true);
    const generated = await readFile(file, 'utf8');
    expect(generated).toBe(await readFile(second.out.trim().replace('wrote ', ''), 'utf8'));
    expect(generated).toBe(generateSpec(await readSample()));
  });

  it('tells the user how many tests and comment-reported findings the spec has', async () => {
    const result = await run(['codegen', samplePath, '--out', join(await tempDir(), 'tests')]);
    expect(result.code).toBe(0);
    expect(result.err).toContain('spec: 1 test(s), 1 finding(s) reported as comments');
    expect(result.err).not.toContain('nothing to assert');
  });

  it('warns on stderr when the trace has nothing to assert', async () => {
    const trace = await readSample();
    trace.findings = [];
    const dir = await tempDir();
    const path = join(dir, 'empty.trace.json');
    await writeFile(path, JSON.stringify(trace), 'utf8');
    const result = await run(['codegen', path, '--out', join(dir, 'tests')]);
    expect(result.code).toBe(0);
    expect(result.err).toContain('spec: 0 test(s), 1 finding(s) reported as comments, placeholder only');
    expect(result.err).toContain('has nothing to assert');
  });

  it('exits 2 for a file that is not a trace', async () => {
    const result = await run(['codegen', taskPath, '--out', await tempDir()]);
    expect(result.code).toBe(2);
    expect(result.err).toContain('is not a tabquest.trace/v1 trace');
  });
});
