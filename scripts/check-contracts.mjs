// Fails when packages/core/src/types.ts drifts from the hash frozen in .orchestra/contracts.sha.
// After an approved contract change (Decision in GOAL.md), refresh with: node scripts/check-contracts.mjs --update
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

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
  // The Kiro brief embeds types.ts in its first ```ts fence; it must stay byte-identical (Kiro builds specs from it).
  const brief = 'docs/KIRO_BRIEF.md';
  if (existsSync(brief)) {
    const fence = readFileSync(brief, 'utf8').match(/^```ts\n([\s\S]*?)^```$/m)?.[1];
    if (fence !== readFileSync('packages/core/src/types.ts', 'utf8')) {
      console.error(`${brief}: first \`\`\`ts block differs from packages/core/src/types.ts`);
      process.exit(1);
    }
    console.log(`${brief} contract block OK`);
  }
}
