#!/usr/bin/env node
// Mutant review for spec focus-graph-core (task 9.2, Requirement 17.7, G-65).
//
//   node packages/core/src/mutation-review.mjs            run every mutant
//   node packages/core/src/mutation-review.mjs M04 M09    run some of them
//
// Each mutant replaces one exact snippet (it must occur exactly once) in one core source file, runs
// `vitest run` for @tabquest/core, records the failing tests, and restores the file. A mutant is
// killed when at least one failing test's full name matches its `expect` pattern, so a kill counts
// only when the property the mutant targets catches it. Exit 1 on any survivor, a missing snippet
// or a red baseline. Not part of `pnpm test`: it runs the suite once per mutant (about 1 s each).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = (file) => join(pkg, 'src', file);
// Run vitest's own entry with this Node binary: no shell and no PATH lookup.
const vitestPkg = createRequire(join(pkg, 'package.json')).resolve('vitest/package.json');
const vitestBin = join(dirname(vitestPkg), JSON.parse(readFileSync(vitestPkg, 'utf8')).bin.vitest);

/** The label template in classify.ts, mutated twice by the G-68 mutants. */
const LABEL = "return focus ? `'${focus.name || focus.tag}' ${focus.role ?? focus.tag}` : id;";

/** @type {{ id: string, targets: string, file: string, find: string, replace: string, expect: RegExp }[]} */
const MUTANTS = [
  {
    id: 'M01', targets: 'P1, P16', file: 'stateHash.ts',
    find: '[sig.url, sig.openDialogs, sig.expanded, sig.focusableHash]',
    replace: '[sig.url, sig.openDialogs, sig.focusableHash]',
    expect: /Property 1\b|Property 16\b/,
  },
  {
    id: 'M02', targets: 'P1 (list order)', file: 'stateHash.ts',
    find: '[sig.url, sig.openDialogs, sig.expanded, sig.focusableHash]',
    replace: '[sig.url, [...sig.openDialogs].sort(), sig.expanded, sig.focusableHash]',
    expect: /Property 1\b/,
  },
  {
    id: 'M03', targets: 'P16 (key order)', file: 'stateHash.ts',
    find: 'JSON.stringify([sig.url, sig.openDialogs, sig.expanded, sig.focusableHash])',
    replace: 'JSON.stringify(sig)',
    expect: /Property 16\b/,
  },
  {
    id: 'M04', targets: 'P2, P11, scc units', file: 'scc.ts',
    find: '} else if (onStack.has(next)) {',
    replace: '} else if (index.has(next)) {',
    expect: /Property 2\b|Property 11\b|scc unit tests/,
  },
  {
    id: 'M05', targets: 'P2, scc units (sorted components)', file: 'scc.ts',
    find: 'result.push(component.sort());',
    replace: 'result.push(component);',
    expect: /Property 2\b|scc unit tests/,
  },
  {
    id: 'M06', targets: 'P3/P7 (drop the <body> filter)', file: 'classify.ts',
    find: 'component.filter((node) => !nodes[node]?.focus.isBody).map(',
    replace: 'component.map(',
    expect: /Property 7\b|Property 3\b/,
  },
  {
    id: 'M07', targets: 'P3, P12, P14 (all-key SCCs)', file: 'classify.ts',
    find: 'const rings = scc(tabOnly);',
    replace: 'const rings = scc(g);',
    expect: /Property 3\b|Property 12\b|Property 14\b/,
  },
  {
    id: 'M08', targets: 'P4, P14 (trap replay)', file: 'classify.ts',
    find: "kind: 'trap',\n        nodes: component,\n        container: dialog,\n        replay: shortestReplay(g, start, first) ?? [],",
    replace: "kind: 'trap',\n        nodes: component,\n        container: dialog,\n        replay: [],",
    expect: /Property 4\b|Property 14\b/,
  },
  {
    id: 'M09', targets: 'P5, P13 (drop the truncated guard)', file: 'classify.ts',
    find: 'if (!truncated && !escapes) {',
    replace: 'if (!escapes) {',
    expect: /Property 5\b|Property 13\b/,
  },
  {
    id: 'M10', targets: 'P6 (no page boundaries)', file: 'classify.ts',
    find: 'const canRecover = new Set([...reachableGoals, ...pageBoundaries]);',
    replace: 'const canRecover = new Set([...reachableGoals]);',
    expect: /recovery to page-level body/,
  },
  {
    id: 'M11', targets: 'P8 (nearest goal)', file: 'classify.ts',
    find: '.sort((a, b) => a.keys.length - b.keys.length)[0];',
    replace: '[0];',
    expect: /Property 8\b/,
  },
  {
    id: 'M12', targets: 'P9, P15, P17 (DFS instead of BFS)', file: 'replayPlan.ts',
    find: 'for (let q = 0; q < queue.length; q++) {\n    const node = queue[q]!;',
    replace: 'while (queue.length > 0) {\n    const node = queue.pop()!;',
    expect: /Property 9\b|Property 15\b|Property 17\b/,
  },
  {
    id: 'M13', targets: 'P10 (exit judged on the first leaving edge only)', file: 'classify.ts',
    find: 'const exit = component\n      .flatMap((node) => g.out.get(node) ?? [])\n      .find(',
    replace:
      'const exit = component\n      .flatMap((node) => g.out.get(node) ?? [])\n      .filter((edge) => !inComponent.has(edge.to))\n      .slice(0, 1)\n      .find(',
    expect: /Property 10\b/,
  },
  {
    id: 'M14', targets: 'P12 (any key from any role qualifies)', file: 'classify.ts',
    find: "['button', 'link'].includes(nodes[edge.from]?.focus.role ?? '')",
    replace: 'true',
    expect: /Property 12\b/,
  },
  {
    id: 'M15', targets: 'P14 (no internal-cycle guard)', file: 'classify.ts',
    find: 'if (internal.length === 0) continue;',
    replace: '',
    expect: /Property 14\b/,
  },
  {
    id: 'M16', targets: 'P17 (ties broken by key name, not input order)', file: 'replayPlan.ts',
    find: 'for (const edge of g.out.get(node) ?? []) {',
    replace: 'for (const edge of [...(g.out.get(node) ?? [])].sort((a, b) => a.key.localeCompare(b.key))) {',
    expect: /Property 17\b/,
  },
  {
    id: 'M17', targets: 'P17 (module-level replay cache, Requirement 15)', file: 'replayPlan.ts',
    find: 'export function shortestReplay(',
    replace:
      "const cache = new Map<string, Key[] | null>();\nexport function shortestReplay(g: Graph, from: NodeId, to: NodeId): Key[] | null {\n  const k = from + '>' + to;\n  if (!cache.has(k)) cache.set(k, uncached(g, from, to));\n  return cache.get(k)!;\n}\nfunction uncached(",
    expect: /Property 17\b/,
  },
  {
    id: 'M18', targets: 'P18 (any looks at its first child only)', file: 'predicate.ts',
    find: 'return p.of.some((child) => evaluate(child, ctx));',
    replace: 'return p.of.length > 0 && evaluate(p.of[0]!, ctx);',
    expect: /Property 18\b/,
  },
  {
    id: 'M19', targets: 'P18, evaluate units (all behaves like any)', file: 'predicate.ts',
    find: 'return p.of.every((child) => evaluate(child, ctx));',
    replace: 'return p.of.some((child) => evaluate(child, ctx));',
    expect: /Property 18\b|evaluate unit tests/,
  },
  {
    id: 'M20', targets: 'evaluate units (empty any is true)', file: 'predicate.ts',
    find: 'return p.of.some((child) => evaluate(child, ctx));',
    replace: 'return p.of.length === 0 || p.of.some((child) => evaluate(child, ctx));',
    expect: /evaluate unit tests/,
  },
  {
    id: 'M21', targets: 'evaluate units (focused ignores role)', file: 'predicate.ts',
    find: 'ctx.focus.role === p.role && ctx.focus.name === p.name',
    replace: 'ctx.focus.name === p.name',
    expect: /evaluate unit tests/,
  },
  {
    id: 'M22', targets: 'evaluate units (invalid pattern is false)', file: 'predicate.ts',
    find: 'return new RegExp(p.pattern).test(ctx.url);',
    replace: 'try { return new RegExp(p.pattern).test(ctx.url); } catch { return false; }',
    expect: /evaluate unit tests/,
  },
  // G-68: explanation text (Requirement 11, Property 19). One line each: same file, same target.
  ...[
    ['M23', 'label drops the role', LABEL, "return focus ? `'${focus.name || focus.tag}'` : id;"],
    ['M24', 'no node-ID fallback, 11.3', LABEL, "return `'${focus.name || focus.tag}' ${focus.role ?? focus.tag}`;"],
    ['M25', 'trap sentence starts lower-case', 'explanation: `Keyboard trap${', 'explanation: `keyboard trap${'],
    ['M26', 'colour word in focus-lost', "'Focus fell back to the page body after the page changed.'", "'Focus fell back to the grey page body after the page changed.'"],
    ['M27', 'intentional-loop names a node ID, not a label', '${exit.key} on ${label(nodes, exit.from)}', '${exit.key} on ${exit.from}'],
    ['M28', 'trap lists node IDs, not labels', '.map((node) => label(nodes, node))', '.map((node) => node)'],
    ['M29', 'completed is always plural', "count(goal.keys.length, 'key press', 'key presses')", "count(goal.keys.length, 'key presses', 'key presses')"],
    ['M30', 'blocked is always plural', "count(reach.size, 'reachable focus position', 'reachable focus positions')", "count(reach.size, 'reachable focus positions', 'reachable focus positions')"],
  ].map(([id, what, find, replace]) => ({ id, targets: `P19 (${what})`, file: 'classify.ts', find, replace, expect: /Property 19\b/ })),
  // G-77: schema mutants for Requirement 18 and Properties 20-21. Contract-side mutants (types.ts is
  // frozen) are applied by hand and recorded in design.md; they fail `tsc`, not vitest.
  ...[
    ['M31', 'R18.1, P21 (FocusSnapshot.isBody not required)',
      '"required": ["selector", "role", "name", "tag", "inDialog", "rect", "visibleFocus", "isBody"]',
      '"required": ["selector", "role", "name", "tag", "inDialog", "rect", "visibleFocus"]', /Requirement 18\b|Property 21\b/],
    ['M32', 'R18.1, P21 (Edge accepts unknown fields)',
      '"type": "object", "additionalProperties": false, "required": ["from", "key", "to"]',
      '"type": "object", "additionalProperties": true, "required": ["from", "key", "to"]', /Requirement 18\b|Property 21\b/],
    ['M33', 'R18.3, P20 (inDialog not nullable)',
      '"inDialog": { "type": ["string", "null"] }', '"inDialog": { "type": "string" }', /Requirement 18\b|Property 20\b/],
    ['M34', 'R18.4, P20 (Space missing from Key)',
      '"key": { "enum": ["Tab", "Shift+Tab", "Enter", "Space", "Escape"] }',
      '"key": { "enum": ["Tab", "Shift+Tab", "Enter", "Escape"] }', /Requirement 18\b|Property 20\b/],
    ['M35', 'R18.3, P20 (Finding.container not nullable)',
      '"container": { "type": ["string", "null"] }', '"container": { "type": "string" }', /Requirement 18\b|Property 20\b/],
    ['M36', 'R18.1, P20 (stats.truncated dropped from properties)',
      '"ms": { "type": "number", "minimum": 0 },\n        "truncated": { "type": "boolean" }',
      '"ms": { "type": "number", "minimum": 0 }', /Requirement 18\b|Property 20\b/],
    ['M37', 'R18.7 (empty explanation accepted)',
      '"explanation": { "type": "string", "minLength": 1 }', '"explanation": { "type": "string" }', /Requirement 18\.7\b/],
    ['M38', 'R18.7 (duplicate task keys accepted)',
      '"minItems": 1, "uniqueItems": true,', '"minItems": 1,', /Requirement 18\.7\b/],
  ].map(([id, targets, find, replace, expect]) => ({ id, targets, file: '../schema/trace.v1.json', find, replace, expect })),
  // G-78: the committed golden traces (Requirement 19, Properties 22-23).
  {
    id: 'M39', targets: 'P22 (Escape is not a qualifying exit)', file: 'classify.ts',
    find: "edge.key === 'Escape' ||",
    replace: 'false ||',
    expect: /Property 22\b/,
  },
  {
    id: 'M40', targets: 'P22 (a two-control ring is never a trap)', file: 'classify.ts',
    find: 'if (!truncated && !escapes) {',
    replace: 'if (!truncated && !escapes && component.length > 2) {',
    expect: /Property 22\b/,
  },
  {
    id: 'M41', targets: 'P23 (ring entry follows edge order)', file: 'classify.ts',
    find: 'const first = component[0]!;',
    replace: 'const first = [...g.out.keys()].find((node) => component.includes(node)) ?? component[0]!;',
    expect: /Property 23\b/,
  },
];

const scratch = mkdtempSync(join(tmpdir(), 'tq-mutants-'));

/** Runs the core suite and returns the full names of failing tests (or throws if vitest itself broke). */
function failingTests() {
  const out = join(scratch, 'result.json');
  rmSync(out, { force: true });
  spawnSync(process.execPath, [vitestBin, 'run', '--reporter=json', `--outputFile=${out}`], {
    cwd: pkg,
    encoding: 'utf8',
  });
  let report;
  try {
    report = JSON.parse(readFileSync(out, 'utf8'));
  } catch {
    throw new Error('vitest wrote no JSON report');
  }
  const failed = report.testResults.flatMap((file) =>
    file.assertionResults.filter((t) => t.status === 'failed').map((t) => t.fullName),
  );
  // A file that fails to load (syntax error from a bad mutant) has no assertion results.
  const broken = report.testResults.filter((file) => file.status === 'failed' && file.assertionResults.length === 0);
  return { failed, broken: broken.map((file) => file.name), total: report.numTotalTests };
}

const pick = process.argv.slice(2);
const chosen = pick.length > 0 ? MUTANTS.filter((m) => pick.includes(m.id)) : MUTANTS;
let bad = 0;

try {
  const base = failingTests();
  if (base.failed.length > 0 || base.broken.length > 0) {
    console.error(`baseline is red (${base.failed.length} failing): fix the suite before reviewing mutants`);
    process.exit(1);
  }
  console.log(`baseline: ${base.total} tests, 0 failing\n`);
  console.log('| Mutant | Targets | Failing tests | Killed by the target property |');
  console.log('|---|---|---|---|');

  for (const m of chosen) {
    const path = src(m.file);
    const original = readFileSync(path, 'utf8');
    const hits = original.split(m.find).length - 1;
    if (hits !== 1) {
      console.log(`| ${m.id} | ${m.targets} | snippet found ${hits} times in ${m.file} | ERROR |`);
      bad++;
      continue;
    }
    let result;
    try {
      writeFileSync(path, original.replace(m.find, () => m.replace));
      result = failingTests();
    } finally {
      writeFileSync(path, original);
    }
    const onTarget = result.failed.filter((name) => m.expect.test(name));
    const killed = onTarget.length > 0;
    if (!killed) bad++;
    const note = result.broken.length > 0 ? ` (+${result.broken.length} file(s) failed to load)` : '';
    const verdict = killed ? `yes (${onTarget.length})` : 'NO - survived';
    console.log(`| ${m.id} | ${m.targets} | ${result.failed.length}${note} | ${verdict} |`);
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

console.log(`\n${chosen.length - bad} of ${chosen.length} mutants killed by their target property`);
process.exit(bad > 0 ? 1 : 0);
