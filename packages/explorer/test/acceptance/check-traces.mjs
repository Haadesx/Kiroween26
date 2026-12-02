#!/usr/bin/env node
// Assert the three freshly recorded traces carry the verdicts AT1–AT3 require before the workflow
// publishes them as golden. The acceptance suite proves the engine on its own in-memory traces; this
// checks the exact files that will be uploaded and committed, so a wrong or truncated recording
// cannot slip through on a later run.
//
//   node check-traces.mjs <dir>
//
// Exit 0 when every verdict holds, 1 when one fails, 2 on usage error.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
if (dir === undefined) {
  process.stderr.write('usage: node check-traces.mjs <dir>\n');
  process.exit(2);
}

const failures = [];
const check = (ok, message) => {
  if (!ok) failures.push(message);
};

function read(id) {
  const path = join(dir, `${id}.trace.json`);
  if (!existsSync(path)) {
    failures.push(`${id}: ${path} is missing`);
    return null;
  }
  return JSON.parse(readFileSync(path, 'utf8'));
}

const has = (trace, kind) => trace.findings.some((finding) => finding.kind === kind);
const traps = (trace) => trace.findings.filter((finding) => finding.kind === 'trap');

// AT1 — Cursed Checkout: exactly one trap in "Join the Coven", replay ≤15 keys, ≤90 s, not truncated.
const cursed = read('cursed-checkout');
if (cursed !== null) {
  const found = traps(cursed);
  check(cursed.stats.truncated === false, 'cursed-checkout: stats.truncated is true');
  check(found.length === 1, `cursed-checkout: expected exactly 1 trap, got ${found.length}`);
  check(cursed.findings.filter((finding) => finding.kind === 'blocked').length === 1, 'cursed-checkout: expected one blocked finding');
  check(found[0]?.container === 'Join the Coven', `cursed-checkout: trap container is ${JSON.stringify(found[0]?.container)}`);
  check((found[0]?.replay.length ?? Number.POSITIVE_INFINITY) <= 15, 'cursed-checkout: trap replay is longer than 15 keys');
  check(cursed.stats.ms <= 90_000, `cursed-checkout: took ${Math.round(cursed.stats.ms)} ms (limit 90000)`);
}

// AT2 — Haunted Settings: an intentional loop and a completion, with no trap.
const haunted = read('haunted-settings');
if (haunted !== null) {
  check(haunted.stats.truncated === false, 'haunted-settings: stats.truncated is true');
  check(!has(haunted, 'trap'), 'haunted-settings: reported a trap');
  check(has(haunted, 'intentional-loop'), 'haunted-settings: no intentional-loop finding');
  check(has(haunted, 'completed'), 'haunted-settings: no completed finding');
}

// AT3 — Cursed Checkout (?fixed=1): completed, no trap, no blocked.
const fixed = read('cursed-checkout-fixed');
if (fixed !== null) {
  check(fixed.stats.truncated === false, 'cursed-checkout-fixed: stats.truncated is true');
  check(!has(fixed, 'trap'), 'cursed-checkout-fixed: reported a trap');
  check(!has(fixed, 'blocked'), 'cursed-checkout-fixed: reported a blocked finding');
  check(has(fixed, 'completed'), 'cursed-checkout-fixed: no completed finding');
}

if (failures.length > 0) {
  for (const failure of failures) process.stderr.write(`FAIL ${failure}\n`);
  process.exit(1);
}

process.stdout.write('AT1–AT3 verdicts hold on the three recorded traces\n');
