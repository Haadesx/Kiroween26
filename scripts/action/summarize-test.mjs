// node:test only. The file is named `-test.mjs` (not `.test.mjs`) so the repo's vitest run over
// scripts/ does not pick it up and fail with "no test suite found". Run: node --test scripts/action/
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execPath } from 'node:process';
import { test } from 'node:test';
import { fileURLToPath, URL } from 'node:url';
import {
  cell,
  collect,
  evaluate,
  FINDING_KINDS,
  parseFailOn,
  parseResults,
  renderMarkdown,
  shouldFail,
} from './summarize.mjs';

const SCRIPT = fileURLToPath(new URL('./summarize.mjs', import.meta.url).href);

/** Small seeded PRNG so a failing iteration can be reproduced from its seed. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (rand, list) => list[Math.floor(rand() * list.length)];

const finding = (kind, extra = {}) => ({ kind, container: null, explanation: `a ${kind}`, ...extra });
const trace = (id, findings) => ({ task: { id, title: `Title ${id}` }, findings, stats: { macroStates: 3, presses: 9, truncated: false } });

test('parseFailOn: default list, whitespace, case, duplicates and the empty list', () => {
  assert.deepEqual(parseFailOn('trap,blocked'), ['trap', 'blocked']);
  assert.deepEqual(parseFailOn(' Trap , blocked\nfocus-lost trap'), ['trap', 'blocked', 'focus-lost']);
  assert.deepEqual(parseFailOn(''), []);
});

test('parseFailOn: an unknown kind is an error, never a silently disabled gate', () => {
  assert.throws(() => parseFailOn('trap,traps'), /unknown finding kind "traps"/);
});

test('property: fail decision equals "any finding kind is in fail-on" (2000 seeded iterations)', () => {
  for (let seed = 1; seed <= 2000; seed++) {
    const rand = mulberry32(seed);
    const failOn = FINDING_KINDS.filter(() => rand() < 0.4);
    const findings = Array.from({ length: Math.floor(rand() * 8) }, () => finding(pick(rand, FINDING_KINDS)));
    const expected = findings.some((f) => failOn.includes(f.kind));
    assert.equal(shouldFail(findings, failOn), expected, `seed ${seed}`);
  }
});

test('property: pipeline fail decision = any kind in fail-on OR any trace truncated OR any exit 3 OR any explorer error (3000 seeded iterations)', () => {
  for (let seed = 1; seed <= 3000; seed++) {
    const rand = mulberry32(seed);
    const failOn = FINDING_KINDS.filter(() => rand() < 0.4);
    const count = 1 + Math.floor(rand() * 3);
    const traces = new Map();
    const rows = [];
    const all = [];
    let anyTruncated = false;
    let anyError = false;
    let anyExit3 = false;
    for (let i = 0; i < count; i++) {
      const findings = Array.from({ length: Math.floor(rand() * 4) }, () => finding(pick(rand, FINDING_KINDS)));
      const truncated = rand() < 0.25;
      const exploreExit = pick(rand, [0, 1, 0, 1, 2, 3, 4]);
      const path = `t${i}.trace.json`;
      traces.set(path, { task: { id: `t${i}` }, findings, stats: { macroStates: 1, presses: 1, truncated } });
      rows.push({ task: `t${i}.task.json`, trace: path, exploreExit, codegenExit: 0 });
      if (exploreExit === 2 || exploreExit === 4) anyError = true;
      else {
        if (exploreExit === 3) anyExit3 = true;
        all.push(...findings);
        if (truncated) anyTruncated = true;
      }
    }
    const verdict = evaluate(collect(rows, (p) => traces.get(p)), failOn);
    const expected = all.some((f) => failOn.includes(f.kind)) || anyTruncated || anyExit3 || anyError;
    assert.equal(verdict.failed, expected, `pipeline seed ${seed}`);
    assert.equal(verdict.traps, all.filter((f) => f.kind === 'trap').length, `traps seed ${seed}`);
    assert.equal(verdict.blocked, all.filter((f) => f.kind === 'blocked').length, `blocked seed ${seed}`);
  }
});

test('regression: explore exit 0 + a completed finding + stats.truncated is INCONCLUSIVE and fails', () => {
  const partial = { task: { id: 'checkout' }, findings: [finding('completed')], stats: { macroStates: 40, presses: 80, truncated: true } };
  const entries = collect([{ task: 'tasks/checkout.task.json', trace: 'p.json', exploreExit: 0, codegenExit: 0 }], () => partial);
  const verdict = evaluate(entries, ['trap', 'blocked']);
  assert.equal(verdict.failed, true);
  assert.equal(verdict.inconclusive.length, 1);
  assert.match(verdict.inconclusive[0], /tasks\/checkout\.task\.json: INCONCLUSIVE/);
  assert.equal(evaluate(entries, []).failed, true, 'an empty fail-on does not waive it');
  const md = renderMarkdown(entries, ['trap', 'blocked'], verdict);
  assert.match(md, /\| `checkout` \| inconclusive \|/);
  assert.match(md, /\*\*Inconclusive:\*\* tasks\/checkout\.task\.json/);
  assert.match(md, /\*\*Failed\.\*\*/);
  // The same trace without truncation passes.
  const complete = collect([{ task: 't', trace: 'p.json', exploreExit: 0, codegenExit: 0 }], () => ({ ...partial, stats: { ...partial.stats, truncated: false } }));
  assert.equal(evaluate(complete, ['trap', 'blocked']).failed, false);
});
test('regression: explore exit 3 with an untruncated trace is INCONCLUSIVE and fails', () => {
  const clean = { task: { id: 'checkout' }, findings: [finding('completed')], stats: { macroStates: 5, presses: 9, truncated: false } };
  const rows = [{ task: 'tasks/checkout.task.json', trace: 'p.json', exploreExit: 3, codegenExit: 0 }];
  const entries = collect(rows, () => clean);
  const verdict = evaluate(entries, ['trap', 'blocked']);
  assert.equal(verdict.failed, true);
  assert.deepEqual(verdict.errors, []);
  assert.equal(verdict.inconclusive.length, 1);
  assert.match(verdict.inconclusive[0], /tasks\/checkout\.task\.json: INCONCLUSIVE.*exited 3/);
  assert.equal(evaluate(entries, []).failed, true, 'an empty fail-on does not waive it');
  assert.match(renderMarkdown(entries, ['trap', 'blocked'], verdict), /\| `checkout` \| inconclusive \|/);
  // The trace is evidence, so a clean run for the same trace at exit 0 passes.
  assert.equal(evaluate(collect([{ ...rows[0], exploreExit: 0 }], () => clean), ['trap', 'blocked']).failed, false);
  // No trace at all: still inconclusive, not a crash.
  const noTrace = collect(rows, () => { throw new Error('ENOENT'); });
  assert.equal(evaluate(noTrace, []).failed, true);
  assert.equal(evaluate(noTrace, []).inconclusive.length, 1);
});

test('regression: a missing task row (exit 2, no trace) fails the gate and names the path', () => {
  const rows = parseResults('tasks/typo.task.json\t\t2\t\n');
  const entries = collect(rows, () => { throw new Error('must not load a trace'); });
  const verdict = evaluate(entries, []);
  assert.equal(verdict.failed, true);
  assert.match(verdict.errors[0], /^tasks\/typo\.task\.json: /);
  assert.match(renderMarkdown(entries, [], verdict), /\*\*Error:\*\* tasks\/typo\.task\.json/);
  // Next to a passing task it still fails the whole gate.
  const mixed = collect([...rows, { task: 'ok', trace: 'ok', exploreExit: 0, codegenExit: 0 }], () => trace('ok', [finding('completed')]));
  assert.equal(evaluate(mixed, ['trap', 'blocked']).failed, true);
});

test('property: an error always fails, whatever fail-on is (1000 seeded iterations)', () => {
  for (let seed = 1; seed <= 1000; seed++) {
    const rand = mulberry32(seed);
    const failOn = FINDING_KINDS.filter(() => rand() < 0.5);
    const entries = [{ task: 'a.task.json', error: 'tabquest explore exited 2' }];
    if (rand() < 0.5) entries.push({ task: 'b', id: 'b', findings: [], codegenError: null });
    const verdict = evaluate(entries, failOn);
    assert.equal(verdict.failed, true, `seed ${seed}`);
    assert.equal(verdict.errors.length, 1);
  }
});

test('evaluate: zero matched tasks fails with a clear message', () => {
  const verdict = evaluate([], ['trap']);
  assert.equal(verdict.failed, true);
  assert.match(verdict.errors[0], /no task files matched/);
});

test('evaluate: findings outside fail-on pass; a codegen failure fails', () => {
  const ok = [{ task: 't', id: 't', findings: [finding('intentional-loop'), finding('completed')], codegenError: null }];
  assert.equal(evaluate(ok, ['trap', 'blocked']).failed, false);
  assert.equal(evaluate(ok, ['intentional-loop']).failed, true);
  const bad = [{ task: 't', id: 't', findings: [], codegenError: 'tabquest codegen exited 2' }];
  assert.equal(evaluate(bad, []).failed, true);
});

test('parseResults: reads rows and rejects a malformed line', () => {
  assert.deepEqual(parseResults('a.json\tout/a.trace.json\t1\t0\n\n'), [
    { task: 'a.json', trace: 'out/a.trace.json', exploreExit: 1, codegenExit: 0 },
  ]);
  assert.throws(() => parseResults('a.json\tonly-two'), /results line 1/);
});

test('collect: exit 2 and unreadable traces become errors, exit 0/1/3 load the trace', () => {
  const rows = [
    { task: 'crash.json', trace: 'x', exploreExit: 2, codegenExit: null },
    { task: 'missing.json', trace: 'nope', exploreExit: 1, codegenExit: null },
    { task: 'ok.json', trace: 'ok', exploreExit: 1, codegenExit: 0 },
    { task: 'truncated.json', trace: 'ok', exploreExit: 3, codegenExit: 0 },
  ];
  const entries = collect(rows, (path) => {
    if (path === 'ok') return trace('ok', [finding('trap', { container: 'Join the Coven' })]);
    throw new Error('ENOENT');
  });
  assert.match(entries[0].error, /exited 2/);
  assert.match(entries[1].error, /no readable trace/);
  assert.equal(entries[2].id, 'ok');
  assert.equal(entries[2].findings[0].container, 'Join the Coven');
  // Exit 3 is a produced trace: it loads, and evaluate() marks it inconclusive from stats.truncated.
  assert.equal(entries[3].id, 'ok');
  assert.equal(entries[3].error, undefined);
});

test('cell: escapes pipes, newlines, backslashes and HTML so a finding cannot break the table', () => {
  assert.equal(cell('a | b\nc <script>'), 'a \\| b c &lt;script>');
  assert.equal(cell('a\\|b'), 'a\\\\\\|b');
});

test('renderMarkdown: table row, explanation line, disclaimer, no certification claim', () => {
  const entries = [
    { task: 'x', id: 'cursed-checkout', title: 'Cursed', findings: [finding('trap', { container: 'Join the Coven', explanation: 'Escape | did nothing' })], stats: { macroStates: 4, presses: 12, truncated: true }, codegenError: null },
    { task: 'y', id: 'haunted-settings', title: '', findings: [], stats: null, codegenError: null },
    { task: 'z.task.json', error: 'boom' },
  ];
  const verdict = evaluate(entries, ['trap', 'blocked']);
  const md = renderMarkdown(entries, ['trap', 'blocked'], verdict);
  assert.match(md, /\| `cursed-checkout` \| fail \| 1 \| 0 \| 1 \| 4 states, 12 presses, stopped at a bound \|/);
  assert.match(md, /\| trap \| dialog "Join the Coven" \| Escape \\\| did nothing \|/);
  assert.match(md, /\| `haunted-settings` \| no findings \|/);
  assert.match(md, /\*\*Error:\*\* z\.task\.json: boom/);
  assert.match(md, /not WCAG certification/);
  assert.doesNotMatch(md, /\baccessible\b|compliant|certified/i);
});

test('CLI: writes summary and outputs, exit code follows the gate, --no-exit-code overrides', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tq-summarize-'));
  try {
    const tracePath = join(dir, 'cursed.trace.json');
    writeFileSync(tracePath, JSON.stringify(trace('cursed', [finding('trap'), finding('blocked'), finding('trap')])));
    const results = join(dir, 'results.tsv');
    writeFileSync(results, `cursed.task.json\t${tracePath}\t1\t0\n`);
    const out = join(dir, 'summary.md');
    const outputs = join(dir, 'output.txt');
    const stepSummary = join(dir, 'step.md');
    const run = (...extra) =>
      spawnSync(execPath, [SCRIPT, '--results', results, '--out', out, ...extra], {
        encoding: 'utf8',
        env: { PATH: '', GITHUB_OUTPUT: outputs, GITHUB_STEP_SUMMARY: stepSummary },
      });

    const failing = run();
    assert.equal(failing.status, 1, failing.stderr);
    const text = readFileSync(outputs, 'utf8');
    assert.match(text, /^traps=2$/m);
    assert.match(text, /^blocked=1$/m);
    assert.match(text, /^failed=true$/m);
    assert.match(text, /^summary-path=.*summary\.md$/m);
    assert.match(readFileSync(stepSummary, 'utf8'), /TabQuest keyboard audit/);

    assert.equal(run('--no-exit-code').status, 0);
    assert.equal(run('--fail-on', 'focus-lost').status, 0, 'traps are not in fail-on');
    assert.equal(run('--fail-on', 'bogus').status, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI id: prints the task id and rejects ids that are unsafe in a file name', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tq-id-'));
  try {
    const good = join(dir, 'good.json');
    const bad = join(dir, 'bad.json');
    writeFileSync(good, JSON.stringify({ id: 'cursed-checkout' }));
    writeFileSync(bad, JSON.stringify({ id: '../escape' }));
    const ok = spawnSync(execPath, [SCRIPT, 'id', good], { encoding: 'utf8' });
    assert.equal(ok.stdout, 'cursed-checkout\n');
    assert.equal(spawnSync(execPath, [SCRIPT, 'id', bad], { encoding: 'utf8' }).status, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
