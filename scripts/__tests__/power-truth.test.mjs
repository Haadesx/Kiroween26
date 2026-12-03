// @vitest-environment node
// Spec: .kiro/specs/power-truth/ (Properties 1-5 of design.md). Non-ASCII characters are written as \u escapes.
// The CLI source is the truth; the Power's skills must agree with it (issue #184).
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { RUNS } from '../../packages/core/src/test-arbitraries.ts';

const root = resolve(import.meta.dirname, '..', '..');
const read = (p) => readFileSync(resolve(root, p), 'utf8').replace(/\r\n/g, '\n');
const SKILLS_DIR = 'powers/tabquest-keyboard-audit/skills';
const skills = readdirSync(resolve(root, SKILLS_DIR), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => ({ name: d.name, path: `${SKILLS_DIR}/${d.name}/SKILL.md` }))
  .map((s) => ({ ...s, md: read(s.path) }));
const CLI_SOURCE = read('packages/cli/src/cli.ts');

/** `{ code, meaning }` for each entry of the first `Exit codes:` line (GLOBAL_HELP). */
export function cliExitCodes(source) {
  const line = source.split('\n').find((l) => /^Exit codes:/.test(l));
  if (line === undefined) return [];
  return line
    .slice('Exit codes:'.length)
    .split(/[\u00b7;]/)
    .map((part) => /^\s*(\d+)\s+(.+?)\.?\s*$/.exec(part))
    .filter(Boolean)
    .map((m) => ({ code: Number(m[1]), meaning: m[2] }));
}

/** Command -> set of `--flag` tokens over every `tabquest <command> ...` usage line. */
export function cliUsage(source) {
  const usage = new Map();
  for (const line of source.split('\n')) {
    const m = /^\s*tabquest ([a-z]\w*)\b(.*)$/.exec(line);
    if (!m) continue;
    const flags = usage.get(m[1]) ?? new Set();
    for (const f of m[2].matchAll(/--[a-z][a-z-]*/g)) flags.add(f[0]);
    usage.set(m[1], flags);
  }
  return usage;
}

const cellsOf = (line) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
const unticked = (s) => s.replace(/`/g, '').trim();

/** Each Markdown table whose first header cell is `Code`: its numeric rows as `{ code, cells, line }`. */
export function exitTables(md) {
  const lines = md.split('\n');
  const tables = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (!/^\s*\|/.test(lines[i]) || (i > 0 && /^\s*\|/.test(lines[i - 1]))) continue;
    if (unticked(cellsOf(lines[i])[0] ?? '').toLowerCase() !== 'code') continue;
    const rows = [];
    for (let j = i + 1; j < lines.length && /^\s*\|/.test(lines[j]); j += 1) {
      const cells = cellsOf(lines[j]);
      const code = unticked(cells[0] ?? '');
      if (/^\d+$/.test(code)) rows.push({ code: Number(code), cells, line: j + 1 });
    }
    tables.push({ line: i + 1, rows });
  }
  return tables;
}

/** 1-based lines of headings that contain "exit codes". */
export function exitHeadings(md) {
  return md
    .split('\n')
    .map((l, i) => (/^#{1,6}\s.*exit codes/i.test(l) ? i + 1 : 0))
    .filter(Boolean);
}

/** The markdown with every fenced block blanked out line for line, so line numbers survive. */
const withoutFences = (md) => {
  let inFence = false;
  return md
    .split('\n')
    .map((l) => {
      if (/^\s*```/.test(l)) {
        inFence = !inFence;
        return '';
      }
      return inFence ? '' : l;
    })
    .join('\n');
};

/** Sentences outside fenced blocks (Requirement 2.2), each with its starting line. */
export function sentences(md) {
  const text = withoutFences(md);
  const out = [];
  const re = /(?<=[.!?])[ \t]+(?=[A-Z`*])|\n[ \t]*\n|\n(?=#)/g;
  let start = 0;
  const push = (end) => {
    const s = text.slice(start, end).replace(/\s+/g, ' ').trim();
    if (s) out.push({ text: s, line: text.slice(0, start).split('\n').length + (text[start] === '\n' ? 1 : 0) });
  };
  for (const m of text.matchAll(re)) {
    push(m.index);
    start = m.index + m[0].length;
  }
  push(text.length);
  return out;
}

const MENTIONS_EXIT = /\bexit(?:s|ed)?\b/i;
const MENTIONS_TRUNCATION = /truncat/i;
const DENIAL = /never looks at|looks only at|\bignore[sd]?\b|\bexit\s*`?0`?\b.*\bcome from a truncated/i;

/** Sentences that tie the exit code to truncation and say it does not depend on it (Requirement 2.1). */
export function truncationDenials(md) {
  return sentences(md).filter(
    (s) => MENTIONS_EXIT.test(s.text) && MENTIONS_TRUNCATION.test(s.text) && DENIAL.test(s.text),
  );
}

const INVOCATION = /(?:node\s+packages\/cli\/dist\/bin\.js|pnpm\s+tabquest|(?:^|\s)tabquest)\s+([a-z][\w-]*)(.*)$/;

/** CLI invocations inside fenced blocks: `{ command, flags, line }`. */
export function invocations(md) {
  const out = [];
  let inFence = false;
  md.split('\n').forEach((l, i) => {
    if (/^\s*```/.test(l)) {
      inFence = !inFence;
      return;
    }
    if (!inFence) return;
    const m = INVOCATION.exec(l);
    if (!m) return;
    // Requirement 3.5: the whole option name, as packages/cli/src/args.ts reads it (token up to its first `=`).
    out.push({ command: m[1], flags: [...m[2].matchAll(/(?:^|\s)(--[^\s=]+)/g)].map((f) => f[1]), line: i + 1 });
  });
  return out;
}

/** Code spans outside fenced blocks that start with `--`: the flag name, with its line. */
export function proseFlags(md) {
  const out = [];
  withoutFences(md)
    .split('\n')
    .forEach((l, i) => {
      for (const m of l.matchAll(/`(--[^\s=`]+)[^`]*`/g)) out.push({ flag: m[1], line: i + 1 });
    });
  return out;
}

// Requirement 1.2: what each code's row must name. Written from the spec, not read from the skills.
const MEANING = {
  0: (s) => /\bno\b/i.test(s) && /trap/i.test(s),
  1: (s) => /trap|blocked/i.test(s),
  2: (s) => /usage|crash/i.test(s),
  3: (s) => /truncat|inconclusive/i.test(s),
};

const word = fc.stringMatching(/^[a-z]{1,8}$/);
const words = (max) => fc.array(word, { maxLength: max }).map((w) => w.join(' '));

describe('Property 1: exit-table parsing is exact', () => {
  const row = fc.record({ code: fc.integer({ min: 0, max: 9 }), meaning: words(4).map((w) => w || 'x') });
  const prose = fc.array(fc.stringMatching(/^[A-Za-z][A-Za-z ,.]{0,30}$/), { maxLength: 3 });

  it('returns exactly the rendered codes and meanings, in any order, with or without a third column', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(row, { minLength: 1, maxLength: 6, selector: (r) => r.code }),
        fc.boolean(),
        prose,
        prose,
        (rows, third, before, after) => {
          const head = third ? '| Code | Meaning | Effect |\n|---|---|---|' : '| Code | Meaning |\n|------|---------|';
          const body = rows.map((r) => `| \`${r.code}\` | ${r.meaning} |${third ? ' z |' : ''}`).join('\n');
          const md = [...before, '', head, body, '', ...after].join('\n');
          const tables = exitTables(md);
          expect(tables).toHaveLength(1);
          expect(tables[0].rows.map((r) => r.code)).toEqual(rows.map((r) => r.code));
          expect(tables[0].rows.map((r) => r.cells[1])).toEqual(rows.map((r) => r.meaning));
        },
      ),
      RUNS,
    );
  });

  it('finds no table when the first header cell is not Code', () => {
    fc.assert(
      fc.property(fc.constantFrom('Exit', 'Codes', 'Result', 'Value', 'Kind'), row, (header, r) => {
        expect(exitTables(`| ${header} | Meaning |\n|---|---|\n| ${r.code} | ${r.meaning} |`)).toEqual([]);
      }),
      RUNS,
    );
  });
});

describe('Property 2: invocation parsing is exact', () => {
  const flag = fc.stringMatching(/^[a-z][a-z0-9_.-]{0,12}$/).map((f) => `--${f}`);
  const prefix = fc.constantFrom('node packages/cli/dist/bin.js', 'pnpm tabquest', 'tabquest');
  const value = fc.constantFrom('<url>', 'x.json', 'dir/a', '4173');

  it('returns the command and exactly its flags inside a fence, and nothing outside one', () => {
    fc.assert(
      fc.property(
        prefix,
        fc.stringMatching(/^[a-z]{2,10}$/),
        fc.uniqueArray(fc.record({ flag, inline: fc.boolean(), value }), { maxLength: 5, selector: (f) => f.flag }),
        (pre, command, flags) => {
          const rendered = flags.map((f) => (f.inline ? `${f.flag}=${f.value}` : `${f.flag} ${f.value}`)).join(' ');
          const line = `${pre} ${command} tasks/a.task.json ${rendered}`.trimEnd();
          expect(invocations(`text\n\n\`\`\`bash\n${line}\n\`\`\`\n`)).toEqual([
            { command, flags: flags.map((f) => f.flag), line: 4 },
          ]);
          expect(invocations(`text\n\n${line}\n`)).toEqual([]);
        },
      ),
      RUNS,
    );
  });
});

describe('Property 2b: a supported flag with a suffix is not that flag', () => {
  const usage = cliUsage(CLI_SOURCE);
  const pairs = [...usage].flatMap(([command, flags]) => [...flags].map((f) => ({ command, flag: f })));
  const allFlags = new Set(pairs.map((p) => p.flag));
  const suffix = fc.stringMatching(/^[A-Za-z0-9_.:/+-]{1,6}$/);

  it('reads the whole token in a fence and in a code span (3.5)', () => {
    expect(pairs.length).toBeGreaterThanOrEqual(3);
    fc.assert(
      fc.property(fc.constantFrom(...pairs), suffix, ({ command, flag }, tail) => {
        const long = `${flag}${tail}`;
        fc.pre(!allFlags.has(long));
        const fenced = `x\n\n\`\`\`bash\nnode packages/cli/dist/bin.js ${command} a.json ${long} v\n\`\`\`\n`;
        expect(invocations(fenced)[0].flags).toEqual([long]);
        expect(proseFlags(`Use \`${long} <v>\` here.`)).toEqual([{ flag: long, line: 1 }]);
        expect(allFlags.has(long)).toBe(false);
      }),
      RUNS,
    );
  });

  it('reads --base_url as itself, not as --base (Codex CHANGES 0949a6a on #185)', () => {
    const md = '```bash\nnode packages/cli/dist/bin.js explore tasks/a.task.json --base_url <url> --out=x.json\n```\n';
    expect(invocations(md)[0].flags).toEqual(['--base_url', '--out']);
    expect(proseFlags('Pass `--out2 dir` or `--out=dir`.').map((p) => p.flag)).toEqual(['--out2', '--out']);
  });
});

describe('Property 3: the denial check is sentence-scoped', () => {
  const plain = fc
    .array(word, { maxLength: 6 })
    .map((w) => w.filter((x) => !/exit|ignore|never|looks|only|truncat|come/.test(x)).join(' '));

  it('reports a denial within one sentence and not across a sentence end', () => {
    fc.assert(
      fc.property(plain, plain, plain, plain, (w1, w2, w3, w4) => {
        const one = `Lead ${w1} exit code ${w2} never looks at ${w3} \`stats.truncated\` ${w4}.`;
        expect(truncationDenials(one)).toHaveLength(1);
        const split = `Lead ${w1} exit code ${w2} never looks at ${w3}. Then \`stats.truncated\` ${w4}.`;
        expect(truncationDenials(split)).toEqual([]);
      }),
      RUNS,
    );
  });
});

describe('Property 4: the Power agrees with the CLI', () => {
  const codes = cliExitCodes(CLI_SOURCE);
  const usage = cliUsage(CLI_SOURCE);
  const allFlags = new Set([...usage.values()].flatMap((s) => [...s]));

  it('reads four exit codes and at least three commands from the CLI help (1.4, 3.4)', () => {
    expect(codes.map((c) => c.code)).toEqual([0, 1, 2, 3]);
    expect(usage.size).toBeGreaterThanOrEqual(3);
    expect(skills.length).toBeGreaterThanOrEqual(4);
    expect(skills.flatMap((s) => exitTables(s.md)).length).toBeGreaterThanOrEqual(1);
    expect(skills.flatMap((s) => invocations(s.md)).length).toBeGreaterThanOrEqual(1);
  });

  it.each(skills)('$name: every exit-code table lists the CLI codes with their meaning (1.1, 1.2)', ({ path, md }) => {
    for (const table of exitTables(md)) {
      expect(table.rows.map((r) => r.code).sort(), `${path}:${table.line} codes`).toEqual(codes.map((c) => c.code));
      for (const r of table.rows) {
        expect(MEANING[r.code]?.(r.cells[1] ?? ''), `${path}:${r.line} row ${r.code}: "${r.cells[1]}"`).toBe(true);
      }
    }
  });

  it.each(skills)('$name: every "Exit codes" heading has a table under it (1.3)', ({ path, md }) => {
    const lines = md.split('\n');
    for (const at of exitHeadings(md)) {
      let end = lines.findIndex((l, i) => i >= at && /^#{1,6}\s/.test(l));
      if (end < 0) end = lines.length;
      const section = lines.slice(at, end).join('\n');
      expect(exitTables(section).length, `${path}:${at} has no exit-code table`).toBeGreaterThanOrEqual(1);
    }
  });

  it.each(skills)('$name: no sentence says truncation leaves the exit code unchanged (2.1)', ({ path, md }) => {
    expect(truncationDenials(md).map((s) => `${path}:${s.line}: ${s.text}`)).toEqual([]);
  });

  it.each(skills)('$name: every CLI invocation uses a real command and its flags (3.1, 3.2)', ({ path, md }) => {
    for (const inv of invocations(md)) {
      expect([...usage.keys()], `${path}:${inv.line}`).toContain(inv.command);
      const allowed = new Set([...(usage.get(inv.command) ?? []), '--base-url', '--help']);
      for (const f of inv.flags) expect(allowed.has(f), `${path}:${inv.line} ${inv.command} ${f}`).toBe(true);
    }
  });

  it.each(skills)('$name: every flag in prose is a CLI flag (3.3)', ({ path, md }) => {
    const unknown = proseFlags(md).filter((p) => !allFlags.has(p.flag) && p.flag !== '--base-url');
    expect(unknown.map((p) => `${path}:${p.line} ${p.flag}`)).toEqual([]);
  });
});

describe('Property 5: the tabquest-cli skill states the current contract', () => {
  const md = skills.find((s) => s.name === 'tabquest-cli')?.md ?? '';
  const said = (test) => sentences(md).some((s) => test(s.text));

  it('lists exit 3 and says a truncated run with a trap or blocked finding exits 1 (4.1)', () => {
    expect(exitTables(md).flatMap((t) => t.rows.map((r) => r.code))).toContain(3);
    expect(said((s) => /truncat/i.test(s) && /trap|blocked/.test(s) && /\bexits? `?1`?\b/.test(s))).toBe(true);
  });

  it('says plain replay exits 3 for a truncated fresh run (4.2)', () => {
    const replay = /## Replay\n([\s\S]*?)\n## /.exec(md)?.[1] ?? '';
    const plain = sentences(replay).filter((s) => !s.text.includes('--diff-only'));
    expect(plain.some((s) => /\b3\b/.test(s.text) && /truncat/i.test(s.text))).toBe(true);
  });

  it('keeps the rule that exit 0 needs a completed finding and stats.truncated === false (4.3)', () => {
    expect(said((s) => /completed/.test(s) && /stats\.truncated === false/.test(s))).toBe(true);
    expect(said((s) => /exit 0/i.test(s) && /not (?:a success signal|enough)/i.test(s))).toBe(true);
  });
});
