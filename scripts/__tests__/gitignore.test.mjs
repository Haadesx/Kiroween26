// @vitest-environment node
// Spec: .kiro/specs/ignore-mcp-output/ (Properties 1-2). Asks git itself, so it checks behaviour, not the file's text.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '..', '..');
/** true when git would ignore `path` (exit 0), false when it would not (exit 1). */
function ignored(path) {
  const r = spawnSync('git', ['check-ignore', '--no-index', '-q', path], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0 && r.status !== 1) throw new Error(`git check-ignore failed for ${path}: ${r.stderr}`);
  return r.status === 0;
}

describe('Playwright MCP output is ignored (ignore-mcp-output)', () => {
  it('Property 1: page snapshots and console logs under .playwright-mcp/ are ignored', () => {
    for (const path of [
      '.playwright-mcp/page-2026-12-03T06-41-21-395Z.yml',
      '.playwright-mcp/console-2026-12-03T06-41-21-148Z.log',
      '.playwright-mcp/nested/trace.zip',
    ]) {
      expect(ignored(path), `${path} must be ignored`).toBe(true);
    }
  });

  it('Property 2: evidence, specs and traces stay tracked, even with playwright-mcp in the name', () => {
    for (const path of [
      '.kiro/specs/ignore-mcp-output/requirements.md',
      '.kiro/settings/mcp.json',
      'docs/kiro-evidence/playwright-mcp-walk.md',
      'traces/golden/cursed-checkout.trace.json',
      'powers/tabquest-keyboard-audit/mcp.json',
    ]) {
      expect(ignored(path), `${path} must not be ignored`).toBe(false);
    }
  });
});
