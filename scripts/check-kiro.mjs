// Hackathon rule: .kiro/ must never be gitignored. `git check-ignore` alone passes once .kiro has tracked
// files, so probe representative descendants with --no-index (rules are evaluated even for tracked paths).
import { spawnSync } from 'node:child_process';

const probes = ['.kiro', '.kiro/steering/x.md', '.kiro/specs/x/requirements.md', '.kiro/hooks/x.kiro.hook', '.kiro/agents/x.md', '.kiro/settings/mcp.json'];
let bad = 0;
for (const path of probes) {
  const { status } = spawnSync('git', ['check-ignore', '-q', '--no-index', path]);
  if (status !== 1) {
    bad++;
    console.error(status === 0 ? `${path} is gitignored — remove the rule from .gitignore` : `git check-ignore failed on ${path} (exit ${status})`);
  }
}
if (bad) process.exit(1);
console.log(`.kiro is tracked (${probes.length} paths not ignored)`);
