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
  return exitCodeFor(trace.findings);
}

export async function replayCommand(positionals: string[], values: Values, context: CommandContext): Promise<number> {
  const [target, ...extra] = positionals;
  if (target === undefined || extra.length > 0)
    throw new UsageError('replay takes exactly one trace file or directory');
  const baseUrl = context.baseUrl ?? DEFAULT_BASE_URL;
  const failOnDiff = values.get('--fail-on-diff') === true;
  const paths = await collectTracePaths(resolve(context.cwd, target));

  let differs = false;
  let blocking = false;
  for (const [index, path] of paths.entries()) {
    if (index > 0) context.io.out('\n');
    const recorded = await readTrace(path);
    const fresh = await exploreTask(recorded.task, context, { baseUrl, headed: false });
    const diff = diffTraces(recorded, fresh);
    for (const line of formatDiff(path, recorded, fresh, diff)) context.io.out(`${line}\n`);
    differs ||= !diff.identical;
    blocking ||= blockingFindings(fresh).length > 0;
  }

  if (paths.length > 1) {
    context.io.out('\n');
    context.io.out(`${paths.length} traces replayed · ${differs ? 'differences found' : 'all identical'}\n`);
  }
  return (failOnDiff && differs) || blocking ? 1 : 0;
}

export async function codegenCommand(positionals: string[], values: Values, context: CommandContext): Promise<number> {
  const [tracePath, ...extra] = positionals;
  const out = valueOf(values, '--out');
  if (tracePath === undefined || extra.length > 0) throw new UsageError('codegen takes exactly one trace file');
  if (out === undefined) throw new UsageError('codegen needs --out <dir>');

  const trace = await readTrace(resolve(context.cwd, tracePath));
  const file = resolve(context.cwd, join(out, specFileName(trace.task.id)));
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, generateSpec(trace), 'utf8');
  context.io.out(`wrote ${file}\n`);
  if (!trace.findings.some((finding) => finding.kind === 'trap' || finding.kind === 'completed')) {
    // Nothing to assert yet: warn here so nobody reads the placeholder spec as a generator bug.
    context.io.err(`warning: ${trace.task.id} has no trap or completed finding, so the spec has no assertions\n`);
  }
  return 0;
}
