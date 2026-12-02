#!/usr/bin/env node
// Compare freshly recorded traces with the committed goldens, ignoring run metadata only in the
// comparison — the committed file keeps its real recordedAt/stats.ms/steps[].t.
//
//   node stable-trace.mjs <freshDir> <goldenDir>
//
// Exit 0 when every fresh trace matches its golden; 1 when one is missing or its graph/findings
// changed (the caller then copies the fresh files over the goldens and commits); 2 on usage error.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Recursively sort object keys so two equivalent traces compare equal regardless of write order. */
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  }
  return value;
}

/** The trace with the three wall-clock fields dropped: everything else is a claim about the page. */
export function stable(trace) {
  const copy = {
    ...trace,
    recordedAt: undefined,
    stats: { ...trace.stats, ms: undefined },
    steps: trace.steps.map((step) => ({ i: step.i, key: step.key, node: step.node })),
  };
  return JSON.stringify(canonical(JSON.parse(JSON.stringify(copy))));
}

function usage(message) {
  process.stderr.write(`${message}\nusage: node stable-trace.mjs <freshDir> <goldenDir>\n`);
  process.exit(2);
}

const [freshDir, goldenDir] = process.argv.slice(2);
if (freshDir === undefined || goldenDir === undefined) usage('two directories are required');

const traces = (dir) =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((name) => name.endsWith('.trace.json'))
        .sort()
    : [];

const fresh = traces(freshDir);
const golden = traces(goldenDir);
const changed = [];

for (const file of fresh) {
  const goldenPath = join(goldenDir, file);
  if (!existsSync(goldenPath)) {
    changed.push(`${file}: no committed golden`);
    continue;
  }
  const freshTrace = JSON.parse(readFileSync(join(freshDir, file), 'utf8'));
  const goldenTrace = JSON.parse(readFileSync(goldenPath, 'utf8'));
  if (stable(freshTrace) !== stable(goldenTrace)) changed.push(`${file}: graph or findings changed`);
}

for (const file of golden) {
  if (!fresh.includes(file)) changed.push(`${file}: golden has no fresh trace`);
}

if (changed.length > 0) {
  for (const line of changed) process.stdout.write(`changed ${line}\n`);
  process.exit(1);
}

process.stdout.write(`${fresh.length} golden trace(s) unchanged\n`);
