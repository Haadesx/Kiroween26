#!/usr/bin/env node
// Generates the downloadable @playwright/test specs for the "Export test" button (G-33).
//
// Runs as `prebuild`, so `pnpm --filter @tabquest/web build` always refreshes it from
// traces/{golden,sample}. The output is committed, because unit tests and `tsc --noEmit` must
// work on a fresh clone without building @tabquest/explorer first.
//
// Generation is pure on the explorer side (same trace in, same bytes out), so this file is
// deterministic: entries are sorted by task id and nothing time-based is written.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)); // apps/web/scripts
const webRoot = resolve(here, '..'); // apps/web
const repoRoot = resolve(webRoot, '..', '..');
const explorerEntry = join(repoRoot, 'packages/explorer/dist/index.js');
const outFile = join(webRoot, 'src/trace/specs.generated.ts');

/**
 * apps/web does not declare @tabquest/explorer (and must not depend on a sibling's build order),
 * so nothing guarantees that dist exists or is current. Build both packages here, in dependency
 * order, on every run: a stale dist silently changes what the button downloads, and a fresh
 * clone has no dist to import.
 *
 * Deliberately plain `tsc`, not `pnpm --filter ... build`: nesting pnpm inside a `pnpm -r build`
 * makes the outer run's other packages race the inner install/link step (a clean `pnpm verify`
 * failed once with "Cannot find module 'playwright'" in packages/cli for exactly that reason).
 */
const tsc = join(repoRoot, 'node_modules/typescript/bin/tsc');
for (const pkg of ['core', 'explorer']) {
  console.log(`gen-specs: building packages/${pkg}`);
  execFileSync(process.execPath, [tsc, '-p', join(repoRoot, `packages/${pkg}/tsconfig.build.json`)], {
    stdio: 'inherit',
  });
}

const { generateSpec, specFileName } = await import(pathToFileURL(explorerEntry).href);

/** Every `*.trace.json` in a directory, in a stable order, parsed as a Trace. */
function readTraces(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith('.trace.json'))
    .sort()
    .map((name) => JSON.parse(readFileSync(join(dir, name), 'utf8')));
}

/** Task id -> { trace, source }. Goldens are applied last so they win over a sample. */
const chosen = new Map();
for (const trace of readTraces(join(repoRoot, 'traces/sample'))) {
  chosen.set(trace.task.id, { trace, source: 'sample' });
}
for (const trace of readTraces(join(repoRoot, 'traces/golden'))) {
  chosen.set(trace.task.id, { trace, source: 'golden' });
}
// Real-library reproductions, keyed the way src/trace/loadTraces.ts keys them: a case's before
// recording is the task <case>, its after recording is the Show fix twin <case>-fixed.
const realWorld = join(repoRoot, 'examples/real-world');
for (const name of existsSync(realWorld) ? readdirSync(realWorld).sort() : []) {
  for (const [file, taskId] of [
    ['before', name],
    ['after', `${name}-fixed`],
  ]) {
    const path = join(realWorld, name, `${file}.trace.json`);
    if (!existsSync(path)) continue;
    const trace = JSON.parse(readFileSync(path, 'utf8'));
    // Recorded against examples/real-world served at its root; the site publishes the same pages under
    // fixtures/real-world/, so the spec resolves against the same fixtures base as our own tasks.
    trace.task.startUrl = `/real-world/${name}/${file}.html`;
    chosen.set(taskId, { trace, source: 'real-world' });
  }
}

if (chosen.size === 0) {
  throw new Error(`gen-specs: no traces found under ${relative(repoRoot, join(repoRoot, 'traces'))}`);
}

const specs = {};
for (const taskId of [...chosen.keys()].sort()) {
  const { trace, source } = chosen.get(taskId);
  if (source !== 'real-world' && trace.task.id !== taskId) {
    throw new Error('gen-specs: task id changed while reading traces');
  }
  let spec = generateSpec(trace);
  // codegen exports a trap test only for a trap inside a dialog; these pages' findings are not, so the
  // file holds just the goal test, which passes on the broken page too. Say so where it is read, and
  // drop codegen's generic "red on a page with the reported problem" promise, which this file can't keep.
  if (source === 'real-world' && (spec.match(/^test\(/gm) ?? []).length <= 1) {
    const generic =
      '// Every test asserts the DESIRED behaviour: red on a page with the reported problem,\n// green once the page is fixed. ';
    if (!spec.includes(generic)) throw new Error(`gen-specs: codegen header changed; update the ${taskId} note`);
    spec = spec
      .replace(generic, '// ')
      .replace(
        '\n',
        taskId.endsWith('-fixed')
          ? '\n// NOTE: this file only checks that the goal is reachable by the recorded route on the fixed page.\n'
          : "\n// NOTE: this page's finding is not exported (codegen exports trap tests only for traps inside a dialog).\n" +
              '// This file only checks that the goal is reachable by the recorded route, so it passes on the broken page too.\n',
      );
  }
  specs[taskId] = { fileName: specFileName(taskId), spec };
}

const header = [
  '// Generated by apps/web/scripts/gen-specs.mjs — do not edit by hand.',
  '// Runs as `prebuild`, so `pnpm --filter @tabquest/web build` refreshes it from',
  '// traces/{golden,sample}; for a trace with both, the golden one wins.',
];

/** Template literal so the spec stays readable line-by-line in review instead of one escaped line. */
const asTemplate = (text) => `\`${text.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${')}\``;

/**
 * Run the repo's own Prettier over the output, so `pnpm format` never fights a regenerated file
 * and the committed artifact is byte-identical to what `prettier --check` expects.
 */
async function formatGenerated(source) {
  const { format, resolveConfig } = await import('prettier');
  const config = (await resolveConfig(outFile)) ?? {};
  return format(source, { ...config, parser: 'typescript' });
}

const renderEntry = (taskId, entry) =>
  [
    `  ${JSON.stringify(taskId)}: {`,
    `    fileName: ${JSON.stringify(entry.fileName)},`,
    `    spec: ${asTemplate(entry.spec)},`,
    '  },',
  ].join('\n');

const body = [
  '',
  'export interface GeneratedSpec {',
  '  /** Download name, `<task-id>.spec.ts`. */',
  '  fileName: string;',
  '  /** Full @playwright/test source produced by generateSpec in @tabquest/explorer. */',
  '  spec: string;',
  '}',
  '',
  '/** Keyed by task id. A task with no trace has no entry and its Export button stays disabled. */',
  'export const GENERATED_SPECS: Readonly<Record<string, GeneratedSpec>> = {',
  ...Object.entries(specs).map(([taskId, entry]) => renderEntry(taskId, entry)),
  '};',
  '',
];

// Same bytes in, same bytes out: only touch the file when the generated source actually moved,
// so an unchanged `pnpm -r build` leaves mtimes and watchers alone.
const generated = await formatGenerated(`${header.join('\n')}${body.join('\n')}`);
const previous = existsSync(outFile) ? readFileSync(outFile, 'utf8') : null;
const changed = previous !== generated;
if (changed) writeFileSync(outFile, generated, 'utf8');

const summary = Object.entries(specs)
  .map(([taskId, entry]) => `${taskId} -> ${entry.fileName} (${entry.spec.split('\n').length} lines)`)
  .join(', ');
console.log(`gen-specs: ${relative(repoRoot, outFile)} ${changed ? 'written' : 'unchanged'} (${summary})`);
