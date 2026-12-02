// Hackathon rule: .kiro/ must never be gitignored. `git check-ignore` exits 1 when the path is NOT ignored.
import { spawnSync } from 'node:child_process';

const { status } = spawnSync('git', ['check-ignore', '-q', '.kiro']);
if (status !== 1) {
  console.error(status === 0 ? '.kiro is gitignored — remove it from .gitignore' : `git check-ignore failed (exit ${status})`);
  process.exit(1);
}
console.log('.kiro is tracked (not ignored)');
