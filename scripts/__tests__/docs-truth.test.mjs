// @vitest-environment node
// Spec: .kiro/specs/docs-truth-sync/ (Properties 1-4 of design.md).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '..', '..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');

/**
 * Built-With values a document allows, read from the vocabulary FIELD itself, so a value this test has
 * never heard of (for example `human`) is still extracted and then compared across the documents.
 * Each document has one line shape (trailer example, list item, table row), anchored at line start so
 * prose that merely mentions `Built-With:` is not mistaken for the list.
 */
export function vocabulary(text) {
  const shapes = [
    /^\s*Built-With:\s*(.+)$/, // AGENTS.md trailer example
    /^- `Built-With:?`\s*\S+\s*one of `([^`]+)`/, // CONTRIBUTING.md list item
    /^\|\s*`Built-With`\s*\|[^|]*\|(.+)\|\s*$/, // docs/PROVENANCE.md table row
  ];
  for (const line of text.split('\n')) {
    for (const shape of shapes) {
      const field = line.match(shape)?.[1];
      if (field && /deepseek/.test(field)) return new Set(field.split(/[|,\s`]+/).filter(Boolean));
    }
  }
  return new Set();
}

/** Messages naming each file and value that a document adds or drops against the union of all of them. */
export function vocabularyProblems(docs) {
  const sets = Object.entries(docs).map(([p, t]) => [p, vocabulary(t)]);
  const problems = [];
  for (const [p, s] of sets) {
    if (s.size === 0) problems.push(`${p}: no vocabulary line found`);
    if (!s.has('kgit-script')) problems.push(`${p} lacks kgit-script`);
  }
  const union = new Set(sets.flatMap(([, s]) => [...s]));
  for (const [p, s] of sets) {
    for (const v of union) if (!s.has(v)) problems.push(`${p} lacks ${v}`);
  }
  return problems;
}

/** The blur-to-body sentence must keep the negative rule: confined focus, never an exit by itself. */
export function blurProblems(text) {
  const sentences = text.replace(/\s+/g, ' ').split(/(?<=\.)\s/).filter((s) => /blur to body/i.test(s));
  if (sentences.length === 0) return ['no sentence about a blur to body'];
  const problems = [];
  for (const s of sentences) {
    if (!/confined/i.test(s)) problems.push(`does not say focus stays confined: ${s}`);
    if (/\bexits?\b/i.test(s) && !/\b(neither|not|never)\b[^.]*\bexits?\b/i.test(s)) {
      problems.push(`calls a blur to body an exit: ${s}`);
    }
  }
  return problems;
}

const DOCS = ['AGENTS.md', 'CONTRIBUTING.md', 'docs/PROVENANCE.md'];
const STEERING = ['.kiro/steering/product.md', '.kiro/steering/tech.md'];
const flat = (p) => read(p).replace(/\s+/g, ' ');
const docTexts = () => Object.fromEntries(DOCS.map((p) => [p, read(p)]));

describe('Built-With vocabulary (Requirement 1)', () => {
  it('Property 1: the three documents list the same values, including kgit-script', () => {
    expect(vocabularyProblems(docTexts())).toEqual([]);
  });

  it('Property 1 catches a value added to, or dropped from, one document (Requirement 1.4)', () => {
    const base = docTexts();
    const add = (p, from, to) => ({ ...base, [p]: base[p].replace(from, to) });
    const mutants = [
      [add('AGENTS.md', '| kgit-script', '| kgit-script | human'), 'CONTRIBUTING.md lacks human'],
      [add('CONTRIBUTING.md', '| kgit-script`', '| kgit-script | human`'), 'AGENTS.md lacks human'],
      [add('docs/PROVENANCE.md', '`kgit-script` |', '`kgit-script`, `human` |'), 'AGENTS.md lacks human'],
      [add('AGENTS.md', ' | kgit-script', ''), 'AGENTS.md lacks kgit-script'],
    ];
    for (const [docs, expected] of mutants) expect(vocabularyProblems(docs)).toContain(expected);
  });

  it('Property 2: each document explains kgit-script as bookkeeping', () => {
    for (const p of DOCS) {
      const sentences = flat(p).split(/(?<=\.)\s/);
      const hit = sentences.find((s) => s.includes('kgit-script') && /bookkeeping/i.test(s));
      expect(hit, `${p}: no sentence ties kgit-script to bookkeeping`).toBeTruthy();
    }
  });
});

describe('steering states the shipped trap rule (Requirement 2)', () => {
  it('Property 3: no "proposed/pending #108" wording and no do-not-code instruction', () => {
    const stale = /(proposed|pending)[^.\n]{0,80}#108|#108[^.\n]{0,80}(proposed|pending)/i;
    for (const p of STEERING) {
      const t = flat(p);
      expect(t.match(stale)?.[0], `${p} still calls #108 proposed or pending`).toBeUndefined();
      expect(t, `${p} still says not to code against the rule`).not.toMatch(/do not code or test against/i);
      expect(t, `${p} keeps the superseded top-level-ring exemption`).not.toMatch(/it is not the page's top-level ring/i);
    }
  });

  it('Property 4: both files carry the shipped rule', () => {
    for (const p of STEERING) {
      const t = flat(p);
      expect(t, `${p}: page-level boundary`).toMatch(/page-level/i);
      expect(t, `${p}: recovery`).toMatch(/recover/i);
      expect(t, `${p}: no re-entering the ring`).toMatch(/without re-entering|does not return to the ring/i);
      expect(t, `${p}: inconclusive`).toMatch(/inconclusive/i);
      expect(blurProblems(read(p)), `${p}: blur to body is not an exit`).toEqual([]);
      expect(t, `${p}: exit must reach page-level focus or the goal`).toMatch(/(page-level focus|route to recovery)[^.]*goal/i);
    }
    expect(flat('.kiro/steering/tech.md'), 'tech.md: unexplored').toMatch(/unexplored/i);
  });
});

describe('blur to body stays a non-exit (Requirement 2.3)', () => {
  it('Property 5: a steering reversal, or a dropped negative, fails', () => {
    for (const p of STEERING) {
      const t = read(p);
      const m = t.match(/A blur to body[\s\S]*?\.\s/);
      expect(m, `${p}: blur sentence`).toBeTruthy();
      const reversed = t.replace(m[0], 'A blur to body counts as an exit by itself. ');
      expect(blurProblems(reversed), `${p}: reversal`).not.toEqual([]);
      const sneaky = t.replace(m[0], 'A blur to body can leave focus confined, but it counts as an exit by itself. ');
      expect(blurProblems(sneaky), `${p}: sneaky reversal`).not.toEqual([]);
      expect(blurProblems(t.replace(m[0], '')), `${p}: sentence removed`).not.toEqual([]);
    }
  });
});
