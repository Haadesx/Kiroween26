// Fails when packages/core/src/types.ts drifts from the hash frozen in .orchestra/contracts.sha.
// After an approved contract change (Decision in GOAL.md), refresh with: node scripts/check-contracts.mjs --update
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const sha = createHash('sha256').update(readFileSync('packages/core/src/types.ts')).digest('hex');
if (process.argv.includes('--update')) {
  writeFileSync('.orchestra/contracts.sha', sha + '\n');
  console.log(`contracts.sha updated: ${sha}`);
} else {
  const frozen = readFileSync('.orchestra/contracts.sha', 'utf8').trim();
  if (frozen !== sha) {
    console.error(`types.ts changed (${sha}) but contracts.sha is ${frozen}. Contract changes need a GOAL.md Decision.`);
    process.exit(1);
  }
  console.log(`contracts OK (${sha.slice(0, 12)})`);
}
