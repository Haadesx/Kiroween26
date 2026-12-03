// @vitest-environment node
// Spec: .kiro/specs/docs-claims/ (Properties 1-6 of design.md). Non-ASCII characters are written as \u escapes.
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '..', '..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');
const golden = (name) => JSON.parse(read(`traces/golden/${name}.trace.json`));
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

/** "five" or "5" -> 5; anything else -> undefined. */
export function words(s) {
  const t = String(s).toLowerCase();
  if (/^\d+$/.test(t)) return Number(t);
  const i = WORDS.indexOf(t);
  return i < 0 ? undefined : i;
}

/** Every match of `re` (global) with its 1-based line number and the line's text. */
export function claimsAbout(text, re) {
  const lines = text.split('\n');
  const out = [];
  lines.forEach((line, i) => {
    for (const m of line.matchAll(re)) out.push({ line: i + 1, text: line, m });
  });
  return out;
}

const cursed = golden('cursed-checkout');
const fixed = golden('cursed-checkout-fixed');
const haunted = golden('haunted-settings');
const keysOf = (t) => t.steps.map((s) => s.key);
const trap = cursed.findings.find((f) => f.kind === 'trap');
const README = read('README.md');
const DEVPOST = read('docs/DEVPOST.md');
const WORD = '(?:\\d+|[a-z]+)';

const hookCount = readdirSync(resolve(root, '.kiro/hooks'))
  .filter((f) => f.endsWith('.json'))
  .reduce((n, f) => n + JSON.parse(read(`.kiro/hooks/${f}`)).hooks.length, 0);
const agentCount = readdirSync(resolve(root, '.kiro/agents')).filter((f) => f.endsWith('.json')).length;

describe('claims that equal the goldens (Requirement 1)', () => {
  it('Property 1: the README demo replay names the Cursed Checkout golden keys and count', () => {
    const hits = claimsAbout(README, new RegExp(`golden recording is (${WORD}) presses \\u2014 ((?:\`[^\`]+\`(?:, )?)+)`, 'g'));
    expect(hits.length, 'README: no "golden recording is N presses" sentence found').toBe(1);
    const { m, line } = hits[0];
    const keys = [...m[2].matchAll(/`([^`]+)`/g)].map((x) => x[1]);
    expect(keys, `README:${line} key list vs golden steps`).toEqual(keysOf(cursed));
    expect(words(m[1]), `README:${line} count "${m[1]}" vs ${keysOf(cursed).length} golden steps`).toBe(keysOf(cursed).length);
  });

  it('Property 2: the README trap witness is the golden trap replay', () => {
    expect(trap, 'cursed golden has no trap finding').toBeTruthy();
    const hits = claimsAbout(README, /\*\*(\d+)-key\*\* replay \(((?:`[^`]+`(?:, )?)+)\)/g);
    expect(hits.length, 'README: no "N-key replay (...)" claim found').toBeGreaterThan(0);
    for (const { m, line } of hits) {
      const keys = [...m[2].matchAll(/`([^`]+)`/g)].map((x) => x[1]);
      expect(keys, `README:${line} replay keys vs golden trap replay`).toEqual(trap.replay);
      expect(Number(m[1]), `README:${line} "${m[1]}-key" vs ${trap.replay.length}`).toBe(trap.replay.length);
    }
  });

  it('Property 3: "completed in N keys" and "N-key replay" match the golden of the fixture on that line', () => {
    const readme = claimsAbout(README, /completed\W+in (\d+) keys/g);
    expect(readme.length, 'README: no "completed in N keys" claim found').toBeGreaterThan(0);
    for (const { m, line, text } of readme) {
      const target = /haunted/i.test(text) ? haunted : /\?fixed=1|-fixed|fixed page/i.test(text) ? fixed : undefined;
      expect(target, `README:${line} "${m[0]}" names no fixture`).toBeTruthy();
      expect(Number(m[1]), `README:${line} "${m[0]}" vs ${keysOf(target).length} golden steps`).toBe(keysOf(target).length);
    }
    const devpost = claimsAbout(DEVPOST, new RegExp(`(${WORD})-key replay`, 'g'));
    expect(devpost.length, 'DEVPOST: no "N-key replay" claim found').toBeGreaterThan(0);
    for (const { m, line, text } of devpost) {
      // The Devpost sentence names the trap replay first and the fixed page second.
      const want = /two-key replay/.test(m[0]) ? trap.replay.length : keysOf(fixed).length;
      expect(words(m[1]), `DEVPOST:${line} "${m[0]}" vs ${want}`).toBe(want);
      expect(text.length).toBeGreaterThan(0);
    }
  });
});

describe('no run-specific numbers in prose (Requirement 2)', () => {
  it('Property 4: README and Devpost point at the trace instead of copying run numbers', () => {
    const bad = [];
    for (const { line, m } of claimsAbout(README, /\d+ key presses mapped/g)) bad.push(`README:${line} "${m[0]}"`);
    for (const { line, m, text } of claimsAbout(README, /(?:about |\u2248\s*)\d+\s*s\b/g)) {
      if (/trace\.json|golden trace/.test(text)) bad.push(`README:${line} "${m[0]}" next to a golden trace`);
    }
    for (const { line, m } of claimsAbout(DEVPOST, /\d+ rows|\d+ commits declare|audit of about \d+ seconds/g)) bad.push(`DEVPOST:${line} "${m[0]}"`);
    expect(bad, 'run-specific numbers copied into prose').toEqual([]);
  });
});

describe('counts of repository files (Requirement 3)', () => {
  it('Property 5: hook and custom-agent counts in the Devpost draft are right', () => {
    const hooks = claimsAbout(DEVPOST, new RegExp(`(${WORD}) hooks`, 'g'));
    expect(hooks.length, 'DEVPOST: no "N hooks" claim found').toBeGreaterThan(0);
    for (const { m, line } of hooks) expect(words(m[1]), `DEVPOST:${line} "${m[0]}" vs ${hookCount} hooks in .kiro/hooks`).toBe(hookCount);
    const agents = claimsAbout(DEVPOST, new RegExp(`(${WORD}) custom agents`, 'g'));
    expect(agents.length, 'DEVPOST: no "N custom agents" claim found').toBeGreaterThan(0);
    for (const { m, line } of agents) expect(words(m[1]), `DEVPOST:${line} "${m[0]}" vs ${agentCount} agents`).toBe(agentCount);
  });
});

describe('the extractors (self-test)', () => {
  it('Property 6: number words, and the claim regexes find a claim in a sample and not in a clean one', () => {
    expect(words('five')).toBe(5);
    expect(words('7')).toBe(7);
    expect(words('Twelve')).toBe(12);
    expect(words('many')).toBeUndefined();
    expect(claimsAbout('x\nsix hooks and 3 hooks', /(\d+|[a-z]+) hooks/g).map((c) => [c.line, c.m[1]])).toEqual([[2, 'six'], [2, '3']]);
    expect(claimsAbout('784 key presses mapped', /\d+ key presses mapped/g)).toHaveLength(1);
    expect(claimsAbout('key presses mapped', /\d+ key presses mapped/g)).toHaveLength(0);
    expect(hookCount).toBeGreaterThan(0);
    expect(agentCount).toBeGreaterThan(0);
  });
});
