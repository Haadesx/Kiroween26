// @vitest-environment node
// Spec: .kiro/specs/docs-truth-sync/ (Properties 1-4 of design.md).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '..', '..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');
const TOKEN = /\b(?:claude|deepseek|codex|kiro-[a-z]+|kgit-script)\b/g;

/** Built-With values named on the vocabulary line(s) of a document. */
export function vocabulary(text) {
  const lines = text.split('\n').filter((l) => /Built-With/.test(l) && /\|/.test(l) && /deepseek/.test(l));
  return new Set(lines.flatMap((l) => l.match(TOKEN) ?? []));
}

const DOCS = ['AGENTS.md', 'CONTRIBUTING.md', 'docs/PROVENANCE.md'];
const STEERING = ['.kiro/steering/product.md', '.kiro/steering/tech.md'];
const flat = (p) => read(p).replace(/\s+/g, ' ');

describe('Built-With vocabulary (Requirement 1)', () => {
  it('Property 1: the three documents list the same values, including kgit-script', () => {
    const sets = DOCS.map((p) => [p, vocabulary(read(p))]);
    for (const [p, s] of sets) expect(s.size, `${p}: no vocabulary line found`).toBeGreaterThan(0);
    for (const [p, s] of sets) expect([...s], `${p} lacks kgit-script`).toContain('kgit-script');
    const union = new Set(sets.flatMap(([, s]) => [...s]));
    for (const [p, s] of sets) {
      const missing = [...union].filter((v) => !s.has(v));
      expect(missing, `${p} lacks ${missing.join(', ')}`).toEqual([]);
    }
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
      expect(t, `${p}: blur to body is not an exit`).toMatch(/blur to body/i);
      expect(t, `${p}: exit must reach page-level focus or the goal`).toMatch(/(page-level focus|route to recovery)[^.]*goal/i);
    }
    expect(flat('.kiro/steering/tech.md'), 'tech.md: unexplored').toMatch(/unexplored/i);
  });
});
