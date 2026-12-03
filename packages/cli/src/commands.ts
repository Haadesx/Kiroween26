// The three commands. Everything here takes an injected Engine, so tests run them against the
// sample trace without a browser.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { generateSpec, specFileName } from '@tabquest/explorer';
import type { TaskSpec, Trace } from '@tabquest/core';
import { valueOf, type Values } from './args.js';
import { diffTraces, formatDiff } from './diff.js';
import type { Engine } from './engine.js';
import { blockingFindings, collectTracePaths, exitCodeFor, readTask, readTrace, UsageError } from './traces.js';
import { DEFAULT_BASE_URL, resolveTaskUrl } from './url.js';

export interface CommandContext {
  engine: Engine;
  io: { out(text: string): void; err(text: string): void };
  cwd: string;
  env: Record<string, string | undefined>;
  /** Absolute base URL resolved from `--base` / TABQUEST_BASE_URL / the default. */
  baseUrl?: string;
}

/** Explore one task with the task's startUrl resolved under the base path. */
async function exploreTask(
  task: TaskSpec,
  context: CommandContext,
  options: { baseUrl: string; headed: boolean },
): Promise<Trace> {
  const navigable: TaskSpec = { ...task, startUrl: resolveTaskUrl(task.startUrl, options.baseUrl) };
  const trace = await context.engine.explore(navigable, { headed: options.headed });
  // Golden traces stay portable: keep the repo-relative path, not the machine's base URL.
  return { ...trace, task: { ...trace.task, startUrl: task.startUrl } };
}

function printFindings(trace: Trace, io: CommandContext['io']): void {
  if (trace.findings.length === 0) {
    io.err('findings: none\n');
    return;
  }
  io.err(`findings: ${trace.findings.length}\n`);
  for (const finding of trace.findings) {
    const where = finding.container === null ? '' : ` in dialog "${finding.container}"`;
    io.err(`  ${finding.kind}${where} — ${finding.explanation}\n`);
  }
}

function printStats(trace: Trace, io: CommandContext['io']): void {
  const { macroStates, nodes, presses, ms, truncated } = trace.stats;
  io.err(
    `stats: ${macroStates} macro states · ${nodes} nodes · ${presses} presses · ${Math.round(ms)} ms${truncated ? ' · truncated' : ''}\n`,
  );
}

export async function exploreCommand(positionals: string[], values: Values, context: CommandContext): Promise<number> {
  const [taskPath, ...extra] = positionals;
  if (taskPath === undefined || extra.length > 0) throw new UsageError('explore takes exactly one task file');
  const baseUrl = context.baseUrl ?? DEFAULT_BASE_URL;
  const out = valueOf(values, '--out');
  const task = await readTask(resolve(context.cwd, taskPath));

  const trace = await exploreTask(task, context, { baseUrl, headed: values.get('--headed') === true });

  context.io.err(`task: ${trace.task.id} — ${trace.task.title}\n`);
  context.io.err(`url:  ${resolveTaskUrl(task.startUrl, baseUrl)}\n`);
  printStats(trace, context.io);
  printFindings(trace, context.io);

  if (out === undefined) {
    context.io.out(`${JSON.stringify(trace, null, 2)}\n`);
  } else {
    const path = resolve(context.cwd, out);
    await mkdir(dirname(path), { recursive: true });
    await context.engine.writeTrace(trace, path);
    context.io.err(`trace: ${path}\n`);
  }
  const code = exitCodeFor(trace);
  if (code === 3) {
    context.io.err(
      'INCONCLUSIVE: the run was truncated before a verdict could be proven (no trap or blocked finding in the partial graph). Raise the bounds or remove the obstruction and run again.\n',
    );
  }
  return code;
}

export async function replayCommand(positionals: string[], values: Values, context: CommandContext): Promise<number> {
  const [target, ...extra] = positionals;
  if (target === undefined || extra.length > 0)
    throw new UsageError('replay takes exactly one trace file or directory');
  const baseUrl = context.baseUrl ?? DEFAULT_BASE_URL;
  const failOnDiff = values.get('--fail-on-diff') === true;
  const diffOnly = values.get('--diff-only') === true;
  const paths = await collectTracePaths(resolve(context.cwd, target));

  let differs = false;
  let blocking = false;
  let inconclusive = false;
  for (const [index, path] of paths.entries()) {
    if (index > 0) context.io.out('\n');
    const recorded = await readTrace(path);
    const fresh = await exploreTask(recorded.task, context, { baseUrl, headed: false });
    const diff = diffTraces(recorded, fresh);
    for (const line of formatDiff(path, recorded, fresh, diff)) context.io.out(`${line}\n`);
    differs ||= !diff.identical;
    blocking ||= blockingFindings(fresh).length > 0;
    // Under --diff-only the verdict does not count, so any truncated fresh run is inconclusive (Req 14.3),
    // trap or not; without the flag a truncated run with a blocking finding already exits 1.
    if (diffOnly ? fresh.stats.truncated === true : exitCodeFor(fresh) === 3) {
      inconclusive = true;
      context.io.out(
        `${path}: INCONCLUSIVE — the fresh run was truncated${diffOnly ? '' : ' without a trap or blocked finding'}.\n`,
      );
    }
  }

  if (paths.length > 1) {
    context.io.out('\n');
    context.io.out(`${paths.length} traces replayed · ${differs ? 'differences found' : 'all identical'}\n`);
  }
  // --diff-only judges drift alone: a golden trace of a deliberately cursed page always has a fresh trap.
  if (diffOnly ? differs : blocking || (failOnDiff && differs)) return 1;
  return inconclusive ? 3 : 0;
}

export async function codegenCommand(positionals: string[], values: Values, context: CommandContext): Promise<number> {
  const [tracePath, ...extra] = positionals;
  const out = valueOf(values, '--out');
  if (tracePath === undefined || extra.length > 0) throw new UsageError('codegen takes exactly one trace file');
  if (out === undefined) throw new UsageError('codegen needs --out <dir>');

  const trace = await readTrace(resolve(context.cwd, tracePath));
  const file = resolve(context.cwd, join(out, specFileName(trace.task.id)));
  const spec = generateSpec(trace);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, spec, 'utf8');
  context.io.out(`wrote ${file}\n`);

  // Say what came out: a trace can legitimately assert nothing (only blocked findings, or traps with
  // no dialog). The placeholder test keeps Playwright from reporting "No tests found", but the user
  // still deserves to know, at generation time, that the spec only asserts a placeholder.
  const tests = (spec.match(/^test\(/gm) ?? []).length;
  // The placeholder is a skipped test, so it is not counted as an executable one.
  const placeholder = spec.includes('test.skip("no testable finding in this trace"');
  const comments = (spec.match(/^\/\/ (?:trap with no dialog container|goal: )/gm) ?? []).length;
  const suffix = placeholder ? ', placeholder only' : '';
  context.io.err(`spec: ${tests} test(s), ${comments} finding(s) reported as comments${suffix}\n`);
  if (tests === 0) {
    context.io.err(`warning: ${trace.task.id} has nothing to assert — the spec only holds a placeholder\n`);
  }
  return 0;
}
