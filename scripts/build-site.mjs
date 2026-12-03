#!/usr/bin/env node
// Assembles the single static site that GitHub Pages serves from apps/web/dist:
// the Vite web build at /, the fixtures app under /fixtures/, and the traces under /traces/.
// BASE is baked in at build time, so it must match the Pages subpath (/<repo>/).
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const out = join(root, 'apps/web/dist');

const run = (args, env) => execFileSync('pnpm', args, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } });

// The "..." suffix pulls in workspace deps, so @tabquest/core is compiled before web resolves it
// (core's exports point at dist/index.js, not at src).
run(['--filter', '@tabquest/web...', 'build'], { BASE: process.env.BASE ?? '/Kiroween26/' });
run(['--filter', '@tabquest/fixtures', 'build']);

// Fixtures are built with a relative base, so the tree only has to land next to the web index.html.
// A missing dist means the fixtures build produced nothing, and a silent green deploy would 404
// /fixtures/ on the live site.
const fixturesDist = join(root, 'apps/fixtures/dist');
if (!existsSync(fixturesDist)) {
  throw new Error(`fixtures build produced no output: ${fixturesDist} does not exist`);
}
cpSync(fixturesDist, join(out, 'fixtures'), { recursive: true });

// The real-library reproductions (examples/real-world/<case>/before.html and after.html) go under
// /fixtures/real-world/ so the app's "Try it yourself" and Possess links reach them on the same origin.
const realWorld = join(root, 'examples/real-world');
for (const name of readdirSync(realWorld, { withFileTypes: true })) {
  if (!name.isDirectory()) continue;
  for (const page of ['before.html', 'after.html']) {
    const from = join(realWorld, name.name, page);
    if (existsSync(from)) cpSync(from, join(out, 'fixtures/real-world', name.name, page));
  }
}

// Sample traces are fallback demo data; golden traces are authoritative, so they are copied last
// and win any filename collision.
const tracesOut = join(out, 'traces');
mkdirSync(tracesOut, { recursive: true });
let copiedTraces = 0;
for (const kind of ['sample', 'golden']) {
  const dir = join(root, 'traces', kind);
  if (!existsSync(dir)) continue;
  for (const file of readdirSync(dir)) {
    if (!file.endsWith('.trace.json')) continue;
    cpSync(join(dir, file), join(tracesOut, file));
    copiedTraces += 1;
  }
}
if (copiedTraces === 0) {
  throw new Error(
    `no *.trace.json files found under ${join(root, 'traces')}; the deployed site would ship without traces`,
  );
}

// Pages serves through Jekyll unless .nojekyll exists, which would hide files starting with _.
writeFileSync(join(out, '.nojekyll'), '');

console.log(`site assembled at ${out}`);
