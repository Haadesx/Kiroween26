// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  audit,
  BOOTSTRAP_COMMIT,
  countBuiltWith,
  FIELD,
  parseGitLog,
  parseKiroLog,
  pullRequestsIn,
  RECORD,
  renderTable,
  replaceTable,
  TABLE_END,
  TABLE_START,
  trailerLines,
} from '../check-provenance.mjs';

const SHA_A = 'a'.repeat(40);
const SHA_B = 'b'.repeat(40);
const SHA_C = 'c'.repeat(40);

/** Build the exact record shape the CLI asks git for. */
function record(sha, subject, { goal = '', agent = '', builtWith = '', body = '' } = {}) {
  return [sha, subject, goal, agent, builtWith, body].join(FIELD) + RECORD;
}

function commit(sha, subject, trailers = {}) {
  return parseGitLog(record(sha, subject, trailers))[0];
}

function row(shaOrPr) {
  return {
    line: 7,
    cell: shaOrPr,
    shas: [...shaOrPr.matchAll(/\b([0-9a-f]{7,40})\b/gi)].map((match) => match[1].toLowerCase()),
    prs: [...shaOrPr.matchAll(/PR\s*#(\d+)/gi)].map((match) => Number.parseInt(match[1], 10)),
  };
}

describe('BOOTSTRAP_COMMIT', () => {
  it('is the commit the range starts after', () => {
    expect(BOOTSTRAP_COMMIT).toBe('34a0c0d');
  });
});

describe('parseKiroLog', () => {
  const table = [
    '# KIRO_LOG',
    '',
    '| time (ET) | surface | what | artifact path | commit |',
    '| --------- | ------- | ---- | ------------- | ------ |',
    '| 10:00 | IDE | wrote steering | `.kiro/steering/product.md` | `abcdef1` |',
    '| 11:00 | MCP | got stuck | `docs/kiro-evidence/k2.png` | PR #42 |',
    '| 12:00 | hook | replay | `.kiro/hooks/replay.json` |  |',
    '| 13:00 | PBT | properties | `packages/core/src/x.ts` | bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb |',
    '',
    'Not a table row: deadbeef is ignored here.',
  ].join('\n');

  it('keeps only rows that name a commit', () => {
    const rows = parseKiroLog(table);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ cell: '`abcdef1`', shas: ['abcdef1'], prs: [] });
    expect(rows[0]?.line).toBe(5);
  });

  it('reads a PR reference and a full sha', () => {
    const rows = parseKiroLog(table);
    expect(rows[1]).toMatchObject({ shas: [], prs: [42] });
    expect(rows[2]?.shas).toEqual([SHA_B]);
  });

  it('ignores prose that is not a table', () => {
    expect(parseKiroLog('deadbeef is not a row')).toEqual([]);
  });

  it('survives a table with no rows', () => {
    const rows = parseKiroLog(`${'| a | b | c | d | commit |'}\n${'| - | - | - | - | - |'}`);
    expect(rows).toEqual([]);
  });
});

describe('trailerLines and parseGitLog', () => {
  it('reads trailers git parsed', () => {
    const parsed = commit(SHA_A, 'feat: thing (#7)', { goal: 'G-20', agent: 'hades-codex', builtWith: 'codex' });
    expect(parsed).toMatchObject({ sha: SHA_A, goal: 'G-20', agent: 'hades-codex', builtWith: ['codex'] });
    expect(parsed.trailerBlock).toBe(true);
    expect(parsed.prs).toEqual([7]);
  });

  it('falls back to body lines when the trailer block is not last', () => {
    const body = 'Goal: G-36\nAgent: hades-ds-wp1-fixtures\nBuilt-With: deepseek\n\nCo-Authored-By: Someone';
    const parsed = parseGitLog(record(SHA_B, 'feat: possess', { body }))[0];
    expect(parsed?.builtWith).toEqual(['deepseek']);
    expect(parsed?.trailerBlock).toBe(false);
    expect(parsed?.declared).toEqual({ Goal: true, Agent: true, 'Built-With': true });
  });

  it('merges trailer values with body values without duplicating', () => {
    const body = 'Built-With: kiro-pbt\n';
    const parsed = parseGitLog(record(SHA_C, 'feat: pbt', { builtWith: 'kiro-spec', body }))[0];
    expect(parsed?.builtWith).toEqual(['kiro-spec', 'kiro-pbt']);
  });

  it('splits comma-separated body values like the trailer formatter does', () => {
    const body = 'Goal: G-14\nAgent: mate-kiro\nBuilt-With: kiro-cli, kiro-mcp\n\nCo-Authored-By: x';
    const parsed = parseGitLog(record(SHA_C, 'docs(kiro): evidence', { body }))[0];
    expect(parsed?.builtWith).toEqual(['kiro-cli', 'kiro-mcp']);
    expect(parsed?.trailerBlock).toBe(false);
  });

  it('ignores lines that are not records', () => {
    expect(parseGitLog('')).toEqual([]);
    expect(parseGitLog('garbage without separators')).toEqual([]);
  });
});

describe('pullRequestsIn', () => {
  it('reads merge and squash subjects', () => {
    expect(pullRequestsIn('Merge pull request #12 from branch')).toEqual([12]);
    expect(pullRequestsIn('feat: gate (#34)')).toEqual([34]);
    expect(pullRequestsIn('feat: no number here')).toEqual([]);
  });

  it('does not read a mid-subject number', () => {
    expect(pullRequestsIn('feat: (#12) in the middle')).toEqual([]);
  });
});

describe('trailerLines', () => {
  it('collects only the three keys', () => {
    const lines = trailerLines('Goal: G-1\nAgent: x\nBuilt-With: deepseek\nSigned-off-by: y');
    expect(lines).toEqual({ Goal: ['G-1'], Agent: ['x'], 'Built-With': ['deepseek'] });
  });
});

describe('audit (a): KIRO_LOG rows must name a real kiro commit', () => {
  it('fails when the sha does not exist', () => {
    const report = audit({ commits: [], rows: [row('deadbeef1')], rowCommits: new Map() });
    expect(report.failures).toEqual(['docs/KIRO_LOG.md:7: commit deadbeef1 does not exist']);
  });

  it('fails when the commit has no kiro trailer', () => {
    const report = audit({
      commits: [],
      rows: [row('abcdef1')],
      rowCommits: new Map([['abcdef1', { builtWith: ['deepseek'] }]]),
    });
    expect(report.failures[0]).toContain('has no "Built-With: kiro-*" trailer (has: deepseek)');
  });

  it('passes when the commit claims kiro work', () => {
    const report = audit({
      commits: [],
      rows: [row('abcdef1')],
      rowCommits: new Map([['abcdef1', { builtWith: ['kiro-spec'] }]]),
    });
    expect(report.failures).toEqual([]);
  });

  it('fails a row that names only a pull request', () => {
    const report = audit({ commits: [], rows: [row('see PR #42')], rowCommits: new Map() });
    expect(report.failures).toHaveLength(1);
    expect(report.failures[0]).toContain('names no commit sha — pin the commit');
  });
});

describe('audit (b): every kiro commit needs a KIRO_LOG row', () => {
  const kiro = (sha, subject, trailers = {}) =>
    commit(sha, subject, { goal: 'G-15', agent: 'hades-ds-core', builtWith: 'kiro-spec', ...trailers });

  it('matches by sha prefix', () => {
    const prefix = SHA_A.slice(0, 7);
    const report = audit({
      commits: [kiro(SHA_A, 'feat: core')],
      rows: [row(prefix)],
      rowCommits: new Map([[prefix, { builtWith: ['kiro-spec'] }]]),
    });
    expect(report.failures).toEqual([]);
  });

  it('matches by PR number when the row pins another commit of the same PR', () => {
    const other = 'f'.repeat(7);
    const report = audit({
      commits: [kiro(SHA_A, 'feat: core (#42)')],
      rows: [row(`${other} (PR #42)`)],
      rowCommits: new Map([[other, { builtWith: ['kiro-spec'] }]]),
    });
    expect(report.failures).toEqual([]);
  });

  it('fails when a kiro commit names its PR and no row pins it', () => {
    const report = audit({ commits: [kiro(SHA_A, 'feat: core (#42)')], rows: [], rowCommits: new Map() });
    expect(report.failures).toHaveLength(1);
    expect(report.failures[0]).toContain('no KIRO_LOG row mentions it');
    expect(report.failures[0]).toContain('PR #42');
  });

  it('fails when a kiro commit has no row and no PR to fall back on', () => {
    const report = audit({ commits: [kiro(SHA_A, 'feat: core')], rows: [], rowCommits: new Map() });
    expect(report.failures).toHaveLength(1);
    expect(report.failures[0]).toContain('names no PR to fall back on');
  });

  it('counts kiro commits', () => {
    const report = audit({ commits: [kiro(SHA_A, 'x'), kiro(SHA_B, 'y')], rows: [], rowCommits: new Map() });
    expect(report.stats.kiroCommits).toBe(2);
  });
});

describe('audit (c): missing trailers are warnings only', () => {
  it('lists the missing keys', () => {
    const report = audit({ commits: [commit(SHA_A, 'chore: merge', {})], rows: [], rowCommits: new Map() });
    expect(report.failures).toEqual([]);
    expect(report.warnings[0]).toContain('missing Goal, Agent, Built-With');
  });

  it('says when the lines exist but are not a trailer block', () => {
    const body = 'Goal: G-1\nAgent: x\nBuilt-With: deepseek\n\nCo-Authored-By: y';
    const report = audit({ commits: [parseGitLog(record(SHA_A, 'feat: x', { body }))[0]], rows: [], rowCommits: new Map() });
    expect(report.warnings[0]).toContain('present but not a trailer block');
    expect(report.stats.unparsed).toBe(1);
  });

  it('does not warn about a well-formed commit', () => {
    const report = audit({
      commits: [commit(SHA_A, 'feat: x', { goal: 'G-1', agent: 'a', builtWith: 'deepseek' })],
      rows: [],
      rowCommits: new Map(),
    });
    expect(report.warnings).toEqual([]);
  });
});

describe('countBuiltWith and the generated table', () => {
  it('counts each tool and buckets the untrailered commits', () => {
    const commits = [
      commit(SHA_A, 'a', { goal: 'G-1', agent: 'x', builtWith: 'deepseek' }),
      commit(SHA_B, 'b', { goal: 'G-1', agent: 'x', builtWith: 'deepseek,kiro-pbt' }),
      commit(SHA_C, 'c', {}),
    ];
    expect(countBuiltWith(commits)).toEqual([
      { value: 'deepseek', count: 2 },
      { value: '(none)', count: 1 },
      { value: 'kiro-pbt', count: 1 },
    ]);
  });

  it('renders a markdown table', () => {
    expect(renderTable([{ value: 'deepseek', count: 3 }])).toBe('| Built-With | Commits |\n| --- | ---: |\n| `deepseek` | 3 |');
  });

  it('replaces only the marked block, and is idempotent', () => {
    const doc = `intro\n${TABLE_START}\nold table\n${TABLE_END}\noutro\n`;
    const once = replaceTable(doc, 'new table');
    expect(once).toBe(`intro\n${TABLE_START}\nnew table\n${TABLE_END}\noutro\n`);
    expect(replaceTable(once, 'new table')).toBe(once);
  });

  it('refuses a document without markers', () => {
    expect(() => replaceTable('no markers here', 'x')).toThrow(/missing the/);
  });
});
