// Aggregation for the TabQuest GitHub Action (G-48): turn the traces one run produced into a
// markdown job summary, the `traps` / `blocked` outputs and one pass/fail decision.
//
// Dependency-free on purpose: the action runs it before anything else is trusted, and a caller's
// repo never has to install it. Library functions are pure; only `main` touches the filesystem.
//
//   node summarize.mjs --results <results.tsv> --out <summary.md> [--fail-on trap,blocked] [--no-exit-code]
//   node summarize.mjs id <task.json>          print the task id (used to name the trace file)
//
// results.tsv has one line per task: <task file> TAB <trace file> TAB <explore exit> TAB <codegen exit>
// The explore exit code is the CLI's own: 0 no trap/blocked, 1 trap or blocked, 2 usage error or crash, 3 inconclusive (truncated run).
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { argv, env, exit, stderr, stdout } from 'node:process';
import { pathToFileURL } from 'node:url';

/** Mirrors `FindingKind` in packages/core/src/types.ts (frozen; this script must not import it). */
export const FINDING_KINDS = ['trap', 'blocked', 'intentional-loop', 'completed', 'focus-lost'];
export const DEFAULT_FAIL_ON = 'trap,blocked';

export const DISCLAIMER =
  'TabQuest is a bounded keyboard audit (Tab, Shift+Tab, Enter, Space and Escape, within the explorer bounds). ' +
  'It is not WCAG certification and says nothing about states it did not reach.';

/** Parse the `fail-on` input. Unknown kinds are an error so a typo cannot silently disable the gate. */
export function parseFailOn(text) {
  const kinds = String(text ?? '')
    .split(/[\s,]+/)
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part !== '');
  const unknown = kinds.filter((kind) => !FINDING_KINDS.includes(kind));
  if (unknown.length > 0) {
    throw new Error(`fail-on: unknown finding kind ${unknown.map((k) => `"${k}"`).join(', ')}; use any of ${FINDING_KINDS.join(', ')}`);
  }
  return [...new Set(kinds)];
}

/** The gate: true when any finding's kind is in `failOn`. */
export function shouldFail(findings, failOn) {
  const set = new Set(failOn);
  return findings.some((finding) => set.has(finding.kind));
}

export function countKind(findings, kind) {
  return findings.filter((finding) => finding.kind === kind).length;
}

/** Parse results.tsv. Blank lines are ignored; a malformed line is an error, not a skipped task. */
export function parseResults(text) {
  const rows = [];
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (line.trim() === '') continue;
    const [task, trace, exploreExit, codegenExit = ''] = line.split('\t');
    if (task === undefined || trace === undefined || exploreExit === undefined || !/^\d+$/.test(exploreExit.trim())) {
      throw new Error(`results line ${index + 1} is not "<task>\\t<trace>\\t<explore exit>[\\t<codegen exit>]"`);
    }
    rows.push({ task, trace, exploreExit: Number(exploreExit), codegenExit: codegenExit.trim() === '' ? null : Number(codegenExit) });
  }
  return rows;
}

/**
 * Combine result rows with already-loaded traces into per-task entries.
 * `loadTrace(path)` returns a parsed trace or throws; it is injected so tests need no filesystem.
 */
export function collect(rows, loadTrace) {
  return rows.map((row) => {
    if (row.exploreExit !== 0 && row.exploreExit !== 1 && row.exploreExit !== 3) {
      return { task: row.task, error: `tabquest explore exited ${row.exploreExit} (usage error or crash); see the step log` };
    }
    // Exit 3 is the CLI's inconclusive verdict: it fails the gate even if the trace is clean,
    // untruncated or unreadable.
    const exitInconclusive = row.exploreExit === 3;
    let trace;
    try {
      trace = loadTrace(row.trace);
    } catch (error) {
      if (exitInconclusive) {
        return { task: row.task, id: row.task, title: '', findings: [], stats: null, truncated: false, exitInconclusive, codegenError: null };
      }
      return { task: row.task, error: `no readable trace at ${row.trace} (${error instanceof Error ? error.message : String(error)})` };
    }
    const findings = Array.isArray(trace?.findings) ? trace.findings : null;
    if (findings === null && exitInconclusive) {
      return { task: row.task, id: row.task, title: '', findings: [], stats: null, truncated: false, exitInconclusive, codegenError: null };
    }
    if (findings === null) return { task: row.task, error: `${row.trace} has no findings array; not a TabQuest trace` };
    const codegenError = row.codegenExit !== null && row.codegenExit !== 0 ? `tabquest codegen exited ${row.codegenExit}` : null;
    return {
      task: row.task,
      id: trace.task?.id ?? row.task,
      title: trace.task?.title ?? '',
      findings: findings.map((f) => ({
        kind: String(f.kind),
        container: typeof f.container === 'string' ? f.container : null,
        explanation: typeof f.explanation === 'string' ? f.explanation : '',
      })),
      stats: trace.stats ?? null,
      // A run that stopped at a bound explored only part of the maze; see evaluate().
      truncated: trace.stats?.truncated === true,
      exitInconclusive,
      codegenError,
    };
  });
}

/** Overall verdict over `collect` output. Errors always fail, whatever `failOn` says. */
export function evaluate(entries, failOn) {
  const all = entries.flatMap((entry) => entry.findings ?? []);
  const errors = entries.flatMap((entry) => (entry.error ? [`${entry.task}: ${entry.error}`] : entry.codegenError ? [`${entry.task}: ${entry.codegenError}`] : []));
  const noTasks = entries.length === 0;
  if (noTasks) errors.push('no task files matched the `tasks` input');
  // A truncated trace is partial evidence: "no trap found" cannot be claimed, so it fails the gate
  // whatever the explorer's exit code and `fail-on` say. The evidence is still uploaded.
  const inconclusive = entries.flatMap((entry) =>
    entry.truncated || entry.exitInconclusive
      ? [`${entry.task}: INCONCLUSIVE, ${entry.exitInconclusive && !entry.truncated ? 'tabquest explore exited 3 (inconclusive run)' : 'exploration stopped at a bound (truncated trace)'}, so a partial exploration cannot show the absence of a keyboard trap. Narrow the task or raise the explorer bounds.`]
      : [],
  );
  const failingKinds = [...new Set(all.filter((f) => failOn.includes(f.kind)).map((f) => f.kind))];
  return {
    traps: countKind(all, 'trap'),
    blocked: countKind(all, 'blocked'),
    errors,
    inconclusive,
    failingKinds,
    failed: errors.length > 0 || inconclusive.length > 0 || shouldFail(all, failOn),
  };
}

/** Escape a value for a markdown table cell. */
export function cell(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/[\r\n]+/g, ' ')
    .replace(/</g, '&lt;')
    .trim();
}

function statsText(stats) {
  if (!stats) return '';
  const base = `${stats.macroStates} states, ${stats.presses} presses`;
  return stats.truncated ? `${base}, stopped at a bound` : base;
}

function resultText(entry, failOn) {
  if (entry.error) return 'error';
  if (entry.truncated || entry.exitInconclusive) return 'inconclusive';
  if (shouldFail(entry.findings, failOn)) return 'fail';
  return entry.findings.length === 0 ? 'no findings' : 'pass';
}

export function renderMarkdown(entries, failOn, verdict) {
  const lines = [];
  lines.push('## TabQuest keyboard audit', '');
  lines.push(`> ${DISCLAIMER}`, '');
  lines.push(
    `**${verdict.failed ? 'Failed' : 'Passed'}.** Traps: ${verdict.traps}, blocked: ${verdict.blocked}. ` +
      `The gate fails on: ${failOn.length > 0 ? failOn.join(', ') : '(no finding kinds; errors only)'}.`,
    '',
  );
  for (const message of verdict.errors) lines.push(`- **Error:** ${cell(message)}`);
  for (const message of verdict.inconclusive ?? []) lines.push(`- **Inconclusive:** ${cell(message)}`);
  if (verdict.errors.length > 0 || (verdict.inconclusive ?? []).length > 0) lines.push('');

  if (entries.length > 0) {
    lines.push('| Task | Result | Traps | Blocked | Findings | Explored |', '| --- | --- | ---: | ---: | ---: | --- |');
    for (const entry of entries) {
      if (entry.error) {
        lines.push(`| \`${cell(entry.task)}\` | error | | | | |`);
        continue;
      }
      lines.push(
        `| \`${cell(entry.id)}\` | ${resultText(entry, failOn)} | ${countKind(entry.findings, 'trap')} | ${countKind(entry.findings, 'blocked')} | ${entry.findings.length} | ${cell(statsText(entry.stats))} |`,
      );
    }
    lines.push('');
  }

  for (const entry of entries) {
    if (entry.error) continue;
    lines.push(`### ${cell(entry.id)}${entry.title ? `: ${cell(entry.title)}` : ''}`, '');
    if (entry.findings.length === 0) {
      lines.push('No findings in the states this run reached.', '');
      continue;
    }
    lines.push('| Kind | Where | What TabQuest observed |', '| --- | --- | --- |');
    for (const finding of entry.findings) {
      const where = finding.container === null ? 'page' : `dialog "${finding.container}"`;
      lines.push(`| ${cell(finding.kind)} | ${cell(where)} | ${cell(finding.explanation)} |`);
    }
    lines.push('');
  }
  lines.push('Traces and generated `@playwright/test` files are in the uploaded artifact.', '');
  return lines.join('\n');
}

function readOption(args, name) {
  const index = args.indexOf(name);
  if (index === -1) return undefined;
  const value = args[index + 1];
  if (value === undefined || value.startsWith('--')) throw new Error(`${name} needs a value`);
  return value;
}

function main(args) {
  if (args[0] === 'id') {
    const file = args[1];
    if (file === undefined) throw new Error('usage: summarize.mjs id <task.json>');
    const task = JSON.parse(readFileSync(file, 'utf8'));
    if (typeof task?.id !== 'string' || !/^[A-Za-z0-9._-]+$/.test(task.id)) {
      throw new Error(`${file}: task id must be a non-empty string of letters, digits, ".", "_" or "-"`);
    }
    stdout.write(`${task.id}\n`);
    return 0;
  }

  const resultsPath = readOption(args, '--results');
  const outPath = readOption(args, '--out');
  if (resultsPath === undefined || outPath === undefined) {
    throw new Error('usage: summarize.mjs --results <results.tsv> --out <summary.md> [--fail-on kinds] [--no-exit-code]');
  }
  const failOn = parseFailOn(readOption(args, '--fail-on') ?? DEFAULT_FAIL_ON);
  const rows = parseResults(readFileSync(resultsPath, 'utf8'));
  const entries = collect(rows, (path) => JSON.parse(readFileSync(path, 'utf8')));
  const verdict = evaluate(entries, failOn);
  const markdown = renderMarkdown(entries, failOn, verdict);

  mkdirSync(dirname(resolve(outPath)), { recursive: true });
  writeFileSync(outPath, markdown, 'utf8');
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
  if (env.GITHUB_OUTPUT) {
    appendFileSync(
      env.GITHUB_OUTPUT,
      `traps=${verdict.traps}\nblocked=${verdict.blocked}\nsummary-path=${resolve(outPath)}\nfailed=${verdict.failed}\n`,
    );
  }
  stderr.write(`tabquest action: traps=${verdict.traps} blocked=${verdict.blocked} errors=${verdict.errors.length} inconclusive=${verdict.inconclusive.length} failed=${verdict.failed}\n`);
  for (const message of verdict.errors) stderr.write(`  error: ${message}\n`);
  for (const message of verdict.inconclusive) stderr.write(`  inconclusive: ${message}\n`);
  return verdict.failed && !args.includes('--no-exit-code') ? 1 : 0;
}

if (argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(argv[1])).href) {
  try {
    exit(main(argv.slice(2)));
  } catch (error) {
    stderr.write(`summarize: ${error instanceof Error ? error.message : String(error)}\n`);
    exit(2);
  }
}
