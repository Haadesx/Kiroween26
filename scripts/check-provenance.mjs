#!/usr/bin/env node
// AT9 provenance check: commit trailers and docs/KIRO_LOG.md must agree.
//
//   node scripts/check-provenance.mjs            # check, exit 1 on a failure
//   node scripts/check-provenance.mjs --write    # also refresh the Built-With table in docs/PROVENANCE.md
//
// What fails:
//   (a) a KIRO_LOG row's commit column names a sha that does not exist, or names a commit that
//       carries no `Built-With: kiro-*` trailer;
//   (b) a commit in 34a0c0d..HEAD carries `Built-With: kiro-*` but no KIRO_LOG row mentions it by
//       sha prefix, nor by `PR #n` for the pull request its own message names.
// What only warns:
//   (c) a commit since the bootstrap commit 34a0c0d is missing any of Goal/Agent/Built-With.
//       Bot merges and the teammate's commits are expected to land without them.
//
// Trailers come from `%(trailers:key=…)`. A body line fallback catches commits whose trailer block
// is not the final paragraph (a `Co-Authored-By` after it makes git stop seeing trailers), so the
// report says "not a trailer block" instead of pretending the lines are absent.
//
// The parsers and the audit are pure and exported, so scripts/__tests__/ can test them without git:
//   pnpm exec vitest run --dir scripts

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const BOOTSTRAP_COMMIT = '34a0c0d';
export const KIRO_LOG_PATH = 'docs/KIRO_LOG.md';
export const PROVENANCE_PATH = 'docs/PROVENANCE.md';
export const TABLE_START = '<!-- BEGIN BUILT-WITH TABLE -->';
export const TABLE_END = '<!-- END BUILT-WITH TABLE -->';
export const TRAILER_KEYS = ['Goal', 'Agent', 'Built-With'];
const KIRO_TRAILER = /^kiro-/;
const WARNING_LIMIT = 25;

/** Field and record separators for `git log --format`; neither can appear in a commit body. */
export const FIELD = '\u001f';
export const RECORD = '\u001e';

// ---------------------------------------------------------------- parsers

function rowCells(line) {
  return line
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isSeparator(cells) {
  return cells.length > 0 && cells.every((cell) => /^:?-+:?$/.test(cell));
}

function shasIn(cell) {
  return [...cell.matchAll(/\b([0-9a-f]{7,40})\b/gi)].map((match) => match[1].toLowerCase());
}

function prsIn(cell) {
  return [...cell.matchAll(/PR\s*#(\d+)/gi)].map((match) => Number.parseInt(match[1], 10));
}

/** Rows of docs/KIRO_LOG.md that carry a commit reference. Header, separator and empty rows skipped. */
export function parseKiroLog(markdown) {
  const rows = [];
  markdown.split(/\r?\n/).forEach((line, index) => {
    if (!line.trimStart().startsWith('|')) {
      return;
    }
    const cells = rowCells(line.trim());
    if (cells.length < 5 || isSeparator(cells)) {
      return;
    }
    const commitCell = cells[4] ?? '';
    if (commitCell === '' || /^commit$/i.test(commitCell)) {
      return;
    }
    rows.push({ line: index + 1, cell: commitCell, shas: shasIn(commitCell), prs: prsIn(commitCell) });
  });
  return rows;
}

function splitValues(raw) {
  return raw
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value !== '');
}

/** Trailer-shaped lines anywhere in the body: `Goal: G-1`, `Built-With: deepseek`, … */
export function trailerLines(body) {
  const found = { Goal: [], Agent: [], 'Built-With': [] };
  for (const line of body.split(/\r?\n/)) {
    const match = /^(Goal|Agent|Built-With):\s*(\S.*)$/.exec(line.trim());
    if (match !== null) {
      found[match[1]].push(match[2].trim());
    }
  }
  return found;
}

/** One commit record per `git log` entry produced with the format in readCommits(). */
export function parseGitLog(stdout) {
  return stdout
    .split(RECORD)
    .map((record) => record.replace(/^\n+/, ''))
    .filter((record) => record !== '')
    .map((record) => record.split(FIELD))
    .filter((parts) => parts.length >= 6 && /^[0-9a-f]{40}$/.test(parts[0] ?? ''))
    .map(([sha, subject, goal, agent, builtWith, body]) => {
      // Trailers first; the body fallback only adds values git did not parse as trailers.
      const lines = trailerLines(body ?? '');
      const fromBody = (key) => lines[key] ?? [];
      return {
        sha,
        subject,
        body: body ?? '',
        goal: goal ?? '',
        agent: agent ?? '',
        builtWith: [...new Set([...splitValues(builtWith ?? ''), ...fromBody('Built-With').flatMap(splitValues)])],
        declared: {
          Goal: (goal ?? '') !== '' || fromBody('Goal').length > 0,
          Agent: (agent ?? '') !== '' || fromBody('Agent').length > 0,
          'Built-With': (builtWith ?? '') !== '' || fromBody('Built-With').length > 0,
        },
        trailerBlock: (goal ?? '') !== '' && (agent ?? '') !== '' && (builtWith ?? '') !== '',
        prs: pullRequestsIn(subject ?? ''),
      };
    });
}

/** A commit's own message usually names its PR: "Merge pull request #12 …" or "subject (#12)". */
export function pullRequestsIn(subject) {
  const prs = new Set();
  for (const match of subject.matchAll(/Merge pull request #(\d+)/g)) {
    prs.add(Number.parseInt(match[1], 10));
  }
  for (const match of subject.matchAll(/\(#(\d+)\)\s*$/g)) {
    prs.add(Number.parseInt(match[1], 10));
  }
  return [...prs];
}

export function isKiroCommit(commit) {
  return commit.builtWith.some((value) => KIRO_TRAILER.test(value));
}

/** Does a KIRO_LOG row mention this commit (sha prefix) or its pull request? */
export function rowMentions(row, commit) {
  if (row.shas.some((sha) => commit.sha.startsWith(sha))) {
    return true;
  }
  return commit.prs.length > 0 && row.prs.some((number) => commit.prs.includes(number));
}

// ---------------------------------------------------------------- the audit

/**
 * @param {object} input
 * @param {ReturnType<typeof parseGitLog>} input.commits commits in 34a0c0d..HEAD
 * @param {ReturnType<typeof parseKiroLog>} input.rows KIRO_LOG rows
 * @param {Map<string, {builtWith: string[]}>} input.rowCommits commit info for every sha named by a row;
 *   a sha that is absent from the map does not exist.
 */
export function audit({ commits, rows, rowCommits }) {
  const failures = [];
  const warnings = [];

  // (a) every KIRO_LOG row must pin a real commit that claims Kiro work. A PR reference alone is
  // not enough: the PR's commits are not resolvable from a clone, so the row could point nowhere.
  for (const row of rows) {
    if (row.shas.length === 0) {
      failures.push(
        `${KIRO_LOG_PATH}:${row.line}: "${row.cell}" names no commit sha — pin the commit (a PR alone cannot be verified)`,
      );
      continue;
    }
    for (const sha of row.shas) {
      const info = rowCommits.get(sha);
      if (info === undefined) {
        failures.push(`${KIRO_LOG_PATH}:${row.line}: commit ${sha} does not exist`);
        continue;
      }
      if (!info.builtWith.some((value) => KIRO_TRAILER.test(value))) {
        failures.push(
          `${KIRO_LOG_PATH}:${row.line}: ${sha} has no "Built-With: kiro-*" trailer (has: ${
            info.builtWith.join(', ') || 'none'
          })`,
        );
      }
    }
  }

  // (b) every commit that claims Kiro work must be pinned by a row. A warning here would let a
  // real Kiro commit exist with no evidence at all, which is the thing AT9 is meant to catch.
  const kiroCommits = commits.filter(isKiroCommit);
  for (const commit of kiroCommits) {
    if (rows.some((row) => rowMentions(row, commit))) {
      continue;
    }
    const short = commit.sha.slice(0, 7);
    const prHint =
      commit.prs.length === 0
        ? 'and its message names no PR to fall back on'
        : `and no row pins this sha or PR #${commit.prs.join(', #')}`;
    failures.push(`${short}: Built-With: ${commit.builtWith.join(',')} but no KIRO_LOG row mentions it — ${prHint}`);
  }

  // (c) trailers on every commit since the bootstrap — a warning list, not a gate.
  const untrailered = commits.filter((commit) => !commit.trailerBlock);
  for (const commit of untrailered) {
    const short = commit.sha.slice(0, 7);
    const missing = TRAILER_KEYS.filter((key) => !commit.declared[key]);
    if (missing.length === 0) {
      warnings.push(`${short}: Goal/Agent/Built-With are present but not a trailer block (git cannot parse them)`);
    } else {
      warnings.push(`${short}: missing ${missing.join(', ')} — ${commit.subject.slice(0, 60)}`);
    }
  }

  return {
    failures,
    warnings,
    counts: countBuiltWith(commits),
    stats: {
      commits: commits.length,
      kiroCommits: kiroCommits.length,
      rows: rows.length,
      untrailered: untrailered.length,
      unparsed: untrailered.filter((commit) => TRAILER_KEYS.every((key) => commit.declared[key])).length,
    },
  };
}

/** How many commits each Built-With value accounts for. */
export function countBuiltWith(commits) {
  const counts = new Map();
  for (const commit of commits) {
    const values = commit.builtWith.length === 0 ? ['(none)'] : commit.builtWith;
    for (const value of values) {
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort(([a, left], [b, right]) => right - left || a.localeCompare(b))
    .map(([value, count]) => ({ value, count }));
}

export function renderTable(counts) {
  const lines = ['| Built-With | Commits |', '| --- | ---: |'];
  for (const { value, count } of counts) {
    lines.push(`| \`${value}\` | ${count} |`);
  }
  return lines.join('\n');
}

/** Replace the generated block in docs/PROVENANCE.md, leaving the prose around it alone. */
export function replaceTable(document, table) {
  const start = document.indexOf(TABLE_START);
  const end = document.indexOf(TABLE_END);
  if (start === -1 || end === -1 || end < start) {
    throw new Error(`${PROVENANCE_PATH} is missing the ${TABLE_START} / ${TABLE_END} markers`);
  }
  return `${document.slice(0, start + TABLE_START.length)}\n${table}\n${document.slice(end)}`;
}

// ---------------------------------------------------------------- CLI plumbing

// log and show calls pass --no-show-signature: a log.showSignature setting would otherwise run the
// configured signature verifier on signed commits and mix its output into the parsed fields.
function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' });
}

function hasCommit(sha, cwd) {
  try {
    git(['cat-file', '-e', `${sha}^{commit}`], cwd);
    return true;
  } catch {
    return false;
  }
}

function readCommits(cwd) {
  const range = hasCommit(BOOTSTRAP_COMMIT, cwd) ? `${BOOTSTRAP_COMMIT}..HEAD` : 'HEAD';
  const trailers = TRAILER_KEYS.map((key) => `%(trailers:key=${key},valueonly,separator=%x2C)`).join(FIELD);
  const format = `%H${FIELD}%s${FIELD}${trailers}${FIELD}%B${RECORD}`;
  return { commits: parseGitLog(git(['log', '--no-show-signature', range, `--format=${format}`], cwd)), range };
}

function readRowCommits(rows, cwd) {
  const map = new Map();
  for (const row of rows) {
    for (const sha of row.shas) {
      if (map.has(sha) || !hasCommit(sha, cwd)) {
        continue; // absent from the map means "does not exist"
      }
      const parsed = parseGitLog(
        git(['show', '-s', '--no-show-signature', `--format=%H${FIELD}%s${FIELD}%(trailers:key=Goal,valueonly,separator=%x2C)${FIELD}%(trailers:key=Agent,valueonly,separator=%x2C)${FIELD}%(trailers:key=Built-With,valueonly,separator=%x2C)${FIELD}%B${RECORD}`, sha], cwd),
      );
      map.set(sha, { builtWith: parsed[0]?.builtWith ?? [] });
    }
  }
  return map;
}

function main(argv) {
  const cwd = dirname(dirname(fileURLToPath(import.meta.url)));
  const write = argv.includes('--write');

  if (git(['rev-parse', '--is-shallow-repository'], cwd).trim() === 'true') {
    console.log('provenance: SKIP — shallow clone. Trailers need history: git fetch --unshallow');
    return 0;
  }

  let log = '';
  try {
    log = readFileSync(join(cwd, KIRO_LOG_PATH), 'utf8');
  } catch {
    console.log(`provenance: ${KIRO_LOG_PATH} is missing; treating it as empty`);
  }

  const rows = parseKiroLog(log);
  const { commits, range } = readCommits(cwd);
  const report = audit({ commits, rows, rowCommits: readRowCommits(rows, cwd) });

  console.log(`provenance: ${report.stats.commits} commits in ${range}, ${report.stats.rows} KIRO_LOG rows`);
  for (const failure of report.failures) console.log(`FAIL  ${failure}`);

  const verbose = argv.includes('--verbose');
  const shown = verbose ? report.warnings : report.warnings.slice(0, WARNING_LIMIT);
  for (const warning of shown) console.log(`WARN  ${warning}`);
  if (shown.length < report.warnings.length) {
    console.log(`WARN  … and ${report.warnings.length - shown.length} more (--verbose prints all)`);
  }
  console.log(`totals: ${report.counts.map(({ value, count }) => `${value} ${count}`).join(' · ')}`);
  console.log(
    `provenance: ${report.failures.length} failure(s), ${report.warnings.length} warning(s), ` +
      `${report.stats.kiroCommits} kiro commit(s), ${report.stats.untrailered} without a trailer block ` +
      `(${report.stats.unparsed} of those declare all three but not as trailers)`,
  );
  if (report.stats.unparsed > 0) {
    console.log('hint: git only reads trailers from the final paragraph — put Co-Authored-By before them');
  }

  if (write) {
    const file = join(cwd, PROVENANCE_PATH);
    writeFileSync(file, replaceTable(readFileSync(file, 'utf8'), renderTable(report.counts)));
    console.log(`provenance: wrote ${PROVENANCE_PATH}`);
  }

  return report.failures.length > 0 ? 1 : 0;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(`provenance: crashed — ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  }
}
