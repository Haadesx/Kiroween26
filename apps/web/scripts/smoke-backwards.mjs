#!/usr/bin/env node
// Smoke test for the backwards-focus detector (backwards-wisp, task 9).
//
// Runs `backwardsFocusSteps` over every real trace in traces/sample and traces/golden and prints
// one line per file. Not an assertion: a person reads the counts (the sample's Email -> Join ->
// Email dialog ring must contribute 0). Exits 1 if any trace throws.
//
// Imports the TypeScript source directly via Node's type stripping. That works because
// backwardsFocus.ts only has `import type` lines, which are erased, so it needs no build.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)); // apps/web/scripts
const repoRoot = resolve(here, '..', '..', '..');
const detector = pathToFileURL(join(repoRoot, 'apps/web/src/trace/backwardsFocus.ts')).href;
const { backwardsFocusSteps } = await import(detector);

let failed = false;
let seen = 0;

for (const folder of ['sample', 'golden']) {
  const dir = join(repoRoot, 'traces', folder);
  if (!existsSync(dir)) continue;
  const files = readdirSync(dir)
    .filter((name) => name.endsWith('.trace.json'))
    .sort();
  for (const name of files) {
    seen += 1;
    try {
      const trace = JSON.parse(readFileSync(join(dir, name), 'utf8'));
      const flagged = backwardsFocusSteps(trace);
      const detail = flagged.length === 0 ? '' : ` (steps ${flagged.map((entry) => entry.i).join(', ')})`;
      console.log(`${name}: ${flagged.length} steps flagged${detail}`);
    } catch (error) {
      failed = true;
      console.error(`${name}: threw ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

if (seen === 0) {
  console.error('smoke-backwards: no *.trace.json found under traces/sample or traces/golden');
  failed = true;
}
process.exit(failed ? 1 : 0);
