// @vitest-environment node
// Spec: .kiro/specs/docs-claims/ (Properties 1-8 of design.md). Non-ASCII characters are written as \u escapes.
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { RUNS } from '../../packages/core/src/test-arbitraries.ts';

const root = resolve(import.meta.dirname, '..', '..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');
const golden = (name) => JSON.parse(read(`traces/golden/${name}.trace.json`));
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

/** "five" or "5" -> 5; anything else -> undefined. */
export function words(s) {
  const t = String(s).toLowerCase();
  if (/^\d+$/.test(t)) return Number(t);
  const i = WORDS.indexOf(t);
  return i < 0 ? undefined : i;
}

/** Every match of `re` (global) with its 1-based line number and the line's text. */
export function claimsAbout(text, re) {
  const lines = text.split('\n');
  const out = [];
  lines.forEach((line, i) => {
    for (const m of line.matchAll(re)) out.push({ line: i + 1, text: line, m });
  });
  return out;
}

/**
 * Every match of `re` (global) anywhere in `text`, with its 1-based line and `before`: the paragraph's text up to the
 * match. Lets a claim be tied to the sentence it sits in even when the sentence wraps over several lines.
 */
export function paragraphClaims(text, re) {
  return [...text.matchAll(re)].map((m) => {
    const start = text.lastIndexOf('\n\n', m.index) + 2;
    return { line: text.slice(0, m.index).split('\n').length, before: text.slice(Math.max(start, 0), m.index), m };
  });
}

/** Which fixture a Devpost "N-key replay" is about: the nearer of "trap" and "fixed"/"completes" before it. */
export function replayTarget(before) {
  const at = (re) => Math.max(...[...before.matchAll(re)].map((x) => x.index), -1);
  const trapAt = at(/\btrap\b/gi);
  const fixedAt = at(/\bfixed\b|\bcompletes?\b/gi);
  if (trapAt < 0 && fixedAt < 0) return undefined;
  return fixedAt > trapAt ? 'fixed' : 'trap';
}

/** HTML-like tags GitHub would drop: text outside code that looks like `<name ...>`. Autolinks and known elements pass. */
export function strippedTags(md) {
  const prose = md.replace(/```[\s\S]*?```/g, '').replace(/`[^`]+`/g, '');
  return [...prose.matchAll(/<\/?([A-Za-z][\w-]*)[^>\n]*>/g)]
    .filter((m) => !/^<(?:https?|mailto):/i.test(m[0]) && !KNOWN_HTML.has(m[1].toLowerCase()))
    .map((m) => m[0]);
}
const KNOWN_HTML = new Set(['a', 'br', 'code', 'details', 'summary', 'img', 'kbd', 'p', 'picture', 'source', 'sub', 'sup', 'div', 'span', 'b', 'i', 'em', 'strong']);

/** A duration with a unit: 24 seconds, 6.4 s, 6.4s, 24-second, 6400 ms, about 2 minutes. */
const DURATION = /\d+(?:\.\d+)?\s*-?\s*(?:milliseconds?|ms|seconds?|secs?|s|minutes?|mins?)\b/gi;

/** UI label strings that contain a number of seconds but describe a feature, not a run. Each must exist in the app. */
const UI_LABELS = [['For judges: 60-second tour', 'apps/web/src/app/JudgesTour.tsx']];

const BOUND_WORD = /\b(?:bounds?|bounded|budget|time-?out(?:Ms)?|limit|per task)\b/i;
const MEASURED_WORD = /\b(?:took|takes|taken|ran|runs|running|finished|finishes|completed|lasted|lasts|elapsed|in|after)\b/i;

/**
 * Durations in `text` that are not a constant of the product. The exploration time bound is exempt only when its
 * sentence is about the bound: a bound word in the sentence (or just after the number) and no measured-run word before
 * the number. "an audit that took 90 seconds" is a measurement and is reported. UI labels are exempt.
 */
export function durationClaims(text, boundSeconds) {
  // Same-length blanking keeps line numbers and offsets intact.
  const scrubbed = UI_LABELS.reduce((t, [label]) => t.replaceAll(label, ' '.repeat(label.length)), text);
  const lines = scrubbed.split('\n');
  return [...scrubbed.matchAll(DURATION)]
    .filter((m) => {
      const n = parseFloat(m[0]);
      const unit = m[0].replace(/[\d.\s-]/g, '').toLowerCase();
      const seconds = /^m(?:s|illisecond)/.test(unit) ? n / 1000 : /^min/.test(unit) ? n * 60 : n;
      if (seconds !== boundSeconds) return true;
      const upTo = scrubbed.slice(0, m.index);
      const start = Math.max(upTo.lastIndexOf('\n\n'), ...[...upTo.matchAll(/[.!?]\s/g)].map((x) => x.index + 1), -1) + 1;
      const before = upTo.slice(start);
      const after = scrubbed.slice(m.index + m[0].length).slice(0, 12).split(/[.!?]\s/)[0] ?? '';
      return MEASURED_WORD.test(before) || !(BOUND_WORD.test(before) || BOUND_WORD.test(after));
    })
    .map((m) => {
      const line = scrubbed.slice(0, m.index).split('\n').length;
      return { line, text: lines[line - 1], m };
    });
}

/** Requirement 6: a patrol or the cron, said to run on a schedule, without saying the schedule is off or unverified. */
const PATROL_WORDS = ['patrol', 'patrols', 'cron'];
const SCHEDULE_WORDS = ['nightly', 'scheduled', 'every night', 'each night', 'daily', 'on a schedule'];
const QUALIFIERS = ['paused', 'disabled', 'not verified', 'unverified', 'did not verify', 'never verified', 'by hand', 'off by default'];
const anyWord = (list) => new RegExp(`\\b(?:${list.join('|')})\\b`, 'i');
const PATROL_WORD = anyWord(PATROL_WORDS);
const SCHEDULE_WORD = anyWord(SCHEDULE_WORDS);
const QUALIFIER = anyWord(QUALIFIERS);
/** Sentence borders (6.2): end punctuation + whitespace, a blank line, a newline before a list item, a table cell border. */
const SENTENCE_END = /[.!?](?=\s)|\n\s*\n|\n(?=\s*(?:[-*+]|\d+\.)\s)|\|/g;
/** Clause borders inside a sentence (6.5): `;`, a spaced dash, and before a coordinating or contrast conjunction. */
const CLAUSE_END = /;|\s(?:\u2014|\u2013|--)\s|\s(?=(?:and|but|while|whereas|although|though)\b)/gi;
const SCHEDULE_AT = new RegExp(SCHEDULE_WORD.source, 'gi');
/** Always adverbs: they say when the sentence's patrol runs (6.3). */
const ALWAYS_ADVERB = /^(?:every night|each night|on a schedule)$/i;
/** A word after an adjective schedule word that makes it an adverb instead ("run daily at 03:00"). */
const LINKERS = new Set(['at', 'on', 'in', 'for', 'from', 'to', 'by', 'with', 'since', 'until', 'when', 'and', 'or', 'but', 'while', 'whereas', 'although', 'though', 'so', 'if', 'unless', 'via', 'after', 'before', 'around', 'of']);
const PATROL_HEAD = /^(?:patrol|patrols|cron)$/i;

/** Does the schedule word at `[at, end)` of `sentence` describe a patrol or the cron (6.3)? */
function describesPatrol(sentence, word, end) {
  if (ALWAYS_ADVERB.test(word)) return PATROL_WORD.test(sentence);
  const rest = sentence.slice(end);
  // Adverb: the word ends the clause, or a linker follows it ("Patrols run daily at 03:00").
  if (/^\s*(?:$|[.,;:!?)\]|]|\s(?:\u2014|\u2013|--)\s)/.test(rest)) return PATROL_WORD.test(sentence);
  const tokens = rest.trim().split(/\s+/).slice(0, 3);
  for (let i = 0; i < tokens.length; i += 1) {
    const raw = tokens[i];
    const tok = raw.replace(/^[("'*_`[]+|[)"'*_`\].,;:!?]+$/g, '');
    if (!tok) continue;
    if (LINKERS.has(tok.toLowerCase())) return i === 0 ? PATROL_WORD.test(sentence) : false;
    if (PATROL_HEAD.test(tok)) return true;
    if (/[.,;:!?]$/.test(raw)) return false; // the noun phrase ended on another noun
  }
  return false;
}

/** Words that start another noun phrase between a patrol word and a qualifier said of it (6.7). */
const OTHER_PHRASE = /\b(?:the|a|an|its|their|our|your|this|these|those|with|without)\b/i;
/** What a qualifier can describe (6.7): a patrol, the cron, the schedule or a run. */
const QUALIFIED_HEAD = /^(?:patrol|patrols|cron|schedule|run|runs)$/i;
const ANCHOR_AT = new RegExp(`\\b(?:${[...PATROL_WORDS, ...SCHEDULE_WORDS, 'schedule'].join('|')})\\b`, 'gi');
const QUALIFIER_AT = new RegExp(QUALIFIER.source, 'gi');

/** Is the qualifier at `[at, end)` of `clause` said of a patrol, the cron or the schedule (6.7)? */
function qualifierDescribesPatrol(clause, at, end) {
  const saidOf = () => {
    const anchors = [...clause.slice(0, at).matchAll(ANCHOR_AT)];
    if (!anchors.length) return false;
    const last = anchors[anchors.length - 1];
    return !OTHER_PHRASE.test(clause.slice(last.index + last[0].length, at));
  };
  const rest = clause.slice(end);
  if (/^\s*(?:$|[.,;:!?)\]|]|\s(?:\u2014|\u2013|--)\s)/.test(rest)) return saidOf();
  const tokens = rest.trim().split(/\s+/).slice(0, 5);
  for (let i = 0; i < tokens.length; i += 1) {
    const raw = tokens[i];
    const tok = raw.replace(/^[("'*_`[]+|[)"'*_`\].,;:!?]+$/g, '');
    if (!tok) continue;
    const low = tok.toLowerCase();
    if (LINKERS.has(low)) return i === 0 ? saidOf() : false;
    if (QUALIFIED_HEAD.test(tok)) return true;
    if (/[.,;:!?]$/.test(raw)) return false; // the phrase ended on another noun
    // Determiners, schedule words and other modifiers: keep reading the phrase.
  }
  return false;
}

/** Does `clause` hold a qualifier that describes a patrol, the cron or the schedule (6.5, 6.7)? */
function qualifies(clause) {
  return [...clause.matchAll(QUALIFIER_AT)].some((q) => qualifierDescribesPatrol(clause, q.index, q.index + q[0].length));
}

/** Every sentence of `text` that claims a Patrol schedule with no qualifier in the same clause, with its 1-based line. */
export function scheduleClaims(text) {
  const out = [];
  let start = 0;
  for (const end of [...text.matchAll(SENTENCE_END)].map((m) => m.index).concat(text.length)) {
    const sentence = text.slice(start, end);
    const borders = [...sentence.matchAll(CLAUSE_END)].map((m) => m.index);
    const clauseOf = (i) => {
      const from = Math.max(0, ...borders.filter((b) => b < i));
      const to = Math.min(sentence.length, ...borders.filter((b) => b >= i));
      return sentence.slice(from, to);
    };
    const unexcused = [...sentence.matchAll(SCHEDULE_AT)].some(
      (m) => describesPatrol(sentence, m[0], m.index + m[0].length) && !qualifies(clauseOf(m.index)),
    );
    if (unexcused) {
      const lead = sentence.length - sentence.trimStart().length;
      out.push({ line: text.slice(0, start + lead).split('\n').length, sentence: sentence.trim() });
    }
    start = end + 1;
  }
  return out;
}

const cursed = golden('cursed-checkout');
const fixed = golden('cursed-checkout-fixed');
const haunted = golden('haunted-settings');
const keysOf = (t) => t.steps.map((s) => s.key);
const trap = cursed.findings.find((f) => f.kind === 'trap');
const README = read('README.md');
const DEVPOST = read('docs/DEVPOST.md');
const WRITEUP = read('docs/KIRO_WRITEUP.md');
const WORD = '(?:\\d+|[a-z]+)';

const boundSeconds = Number(/timeoutMs:\s*([\d_]+)/.exec(read('packages/core/src/types.ts'))?.[1].replace(/_/g, '')) / 1000;

const hookCount = readdirSync(resolve(root, '.kiro/hooks'))
  .filter((f) => f.endsWith('.json'))
  .reduce((n, f) => n + JSON.parse(read(`.kiro/hooks/${f}`)).hooks.length, 0);
const agentCount = readdirSync(resolve(root, '.kiro/agents')).filter((f) => f.endsWith('.json')).length;

describe('claims that equal the goldens (Requirement 1)', () => {
  it('Property 1: the README demo replay names the Cursed Checkout golden keys and count', () => {
    const hits = claimsAbout(README, new RegExp(`golden recording is (${WORD}) presses \\u2014 ((?:\`[^\`]+\`(?:, )?)+)`, 'g'));
    expect(hits.length, 'README: no "golden recording is N presses" sentence found').toBe(1);
    const { m, line } = hits[0];
    const keys = [...m[2].matchAll(/`([^`]+)`/g)].map((x) => x[1]);
    expect(keys, `README:${line} key list vs golden steps`).toEqual(keysOf(cursed));
    expect(words(m[1]), `README:${line} count "${m[1]}" vs ${keysOf(cursed).length} golden steps`).toBe(keysOf(cursed).length);
  });

  it('Property 2: the README trap witness is the golden trap replay', () => {
    expect(trap, 'cursed golden has no trap finding').toBeTruthy();
    const hits = claimsAbout(README, /\*\*(\d+)-key\*\* replay \(((?:`[^`]+`(?:, )?)+)\)/g);
    expect(hits.length, 'README: no "N-key replay (...)" claim found').toBeGreaterThan(0);
    for (const { m, line } of hits) {
      const keys = [...m[2].matchAll(/`([^`]+)`/g)].map((x) => x[1]);
      expect(keys, `README:${line} replay keys vs golden trap replay`).toEqual(trap.replay);
      expect(Number(m[1]), `README:${line} "${m[1]}-key" vs ${trap.replay.length}`).toBe(trap.replay.length);
    }
  });

  it('Property 3: "completed in N keys" and "N-key replay" match the golden of the fixture on that line', () => {
    const readme = claimsAbout(README, /completed\W+in (\d+) keys/g);
    expect(readme.length, 'README: no "completed in N keys" claim found').toBeGreaterThan(0);
    for (const { m, line, text } of readme) {
      const target = /haunted/i.test(text) ? haunted : /\?fixed=1|-fixed|fixed page/i.test(text) ? fixed : undefined;
      expect(target, `README:${line} "${m[0]}" names no fixture`).toBeTruthy();
      expect(Number(m[1]), `README:${line} "${m[0]}" vs ${keysOf(target).length} golden steps`).toBe(keysOf(target).length);
    }
    const devpost = paragraphClaims(DEVPOST, new RegExp(`(${WORD})-key replay`, 'g'));
    expect(devpost.length, 'DEVPOST: no "N-key replay" claim found').toBeGreaterThan(0);
    const seen = new Set();
    for (const { m, line, before } of devpost) {
      // Pick the golden from the sentence the claim sits in, not from the number being checked.
      const target = replayTarget(before);
      expect(target, `DEVPOST:${line} "${m[0]}" is not about the trap or the fixed page`).toBeTruthy();
      seen.add(target);
      const want = target === 'trap' ? trap.replay.length : keysOf(fixed).length;
      expect(words(m[1]), `DEVPOST:${line} "${m[0]}" is about the ${target}; the golden has ${want}`).toBe(want);
    }
    expect([...seen].sort(), 'DEVPOST: expected one trap replay claim and one fixed-page replay claim').toEqual(['fixed', 'trap']);
  });
});

describe('no run-specific numbers in prose (Requirement 2)', () => {
  it('Property 4: README and Devpost point at the trace instead of copying run numbers', () => {
    const bad = [];
    for (const { line, m } of claimsAbout(README, /\d+ key presses mapped/g)) bad.push(`README:${line} "${m[0]}"`);
    for (const { line, m, text } of durationClaims(README, boundSeconds)) {
      if (/trace\.json|golden/i.test(text)) bad.push(`README:${line} "${m[0]}" next to a golden trace`);
    }
    for (const { line, m } of claimsAbout(DEVPOST, /\d+ rows|\d+ commits declare/g)) bad.push(`DEVPOST:${line} "${m[0]}"`);
    for (const { line, m } of durationClaims(DEVPOST, boundSeconds)) bad.push(`DEVPOST:${line} "${m[0]}"`);
    expect(bad, 'run-specific numbers copied into prose').toEqual([]);
  });
});

describe('the README renders as written (Requirement 5)', () => {
  it('Property 7: placeholders such as <date> sit in code spans, so GitHub does not strip them as HTML tags', () => {
    expect(strippedTags(README), 'README: tag-like text outside code spans').toEqual([]);
  });
});

describe('the Patrol schedule as it ships (Requirement 6)', () => {
  it('Property 8: no doc says patrols run nightly or on a schedule without saying the cron is paused or unverified', () => {
    const bad = [];
    for (const [name, text] of [['README', README], ['DEVPOST', DEVPOST], ['KIRO_WRITEUP', WRITEUP]]) {
      for (const { line, sentence } of scheduleClaims(text)) bad.push(`${name}:${line} "${sentence}"`);
    }
    expect(bad, 'unqualified Patrol schedule claims (the cron ships enabled:false; no scheduled run is verified)').toEqual([]);
  });

  it('Property 8 (self-test): samples', () => {
    const dev16 = '| **Kiro Crew** | Built the **TabQuest Patrol** Crew app: nightly keyboard-trap patrols with a haunted dashboard. Installed in Crew 0.14.1 | link |';
    expect(scheduleClaims(`intro\n\n${dev16}`)).toEqual([{ line: 3, sentence: 'Built the **TabQuest Patrol** Crew app: nightly keyboard-trap patrols with a haunted dashboard' }]);
    expect(scheduleClaims(dev16.replace('dashboard.', 'dashboard (the cron ships paused).'))).toEqual([]);
    // A qualifier in another cell, bullet or sentence does not excuse the claim (6.2).
    expect(scheduleClaims('| nightly patrols | paused |')).toHaveLength(1);
    expect(scheduleClaims('- nightly patrols\n- the cron is paused')).toHaveLength(1);
    expect(scheduleClaims('It runs nightly patrols. The cron is paused.')).toHaveLength(1);
    expect(scheduleClaims('a nightly cron that ships paused and silent;')).toEqual([]);
    expect(scheduleClaims('we did not verify a scheduled (nightly) patrol; the cron ships paused')).toEqual([]);
    // Out of scope (6.3): a schedule word about something else.
    expect(scheduleClaims('a "new" trap could hide behind an old one in the nightly diff.')).toEqual([]);
    expect(scheduleClaims('Patrols run daily\nat 03:00. Fine.')).toEqual([{ line: 1, sentence: 'Patrols run daily\nat 03:00' }]);
    // Codex CHANGES dfb4a45 on #183 (6.3, 6.5): the qualifier and the schedule word must describe the patrol.
    expect(scheduleClaims('The Patrol runs nightly; the daytime dashboard is disabled.')).toHaveLength(1);
    expect(scheduleClaims('The on-demand Patrol shows the nightly diff.')).toEqual([]);
    expect(scheduleClaims('A nightly summary of patrols.')).toEqual([]);
    expect(scheduleClaims('Patrols run nightly \u2014 the dashboard is paused.')).toHaveLength(1);
    // Codex CHANGES fa3ab04 on #183 (6.7): the qualifier must describe the patrol, the cron or the schedule.
    expect(scheduleClaims('The Patrol runs nightly, with a disabled daytime dashboard.')).toHaveLength(1);
    expect(scheduleClaims('The Patrol runs nightly, with the dashboard disabled.')).toHaveLength(1);
    expect(scheduleClaims('The Patrol runs nightly, disabled by default.')).toEqual([]);
    expect(scheduleClaims('It has unverified nightly patrols.')).toEqual([]);
    // Known limit (6.8): a qualifier before every patrol and schedule word is a false alarm.
    expect(scheduleClaims('Paused by default, the Patrol runs nightly.')).toHaveLength(1);
  });

  it('Property 8c (seeded): a qualifier excuses a claim only when it describes the patrol, the cron or the schedule', () => {
    // Oracle written from Requirement 6.7, not from the lists under test.
    const patrol = fc.constantFrom('patrol', 'patrols', 'cron', 'Patrol');
    const adverb = fc.constantFrom('nightly', 'daily', 'every night', 'each night', 'on a schedule');
    const qualifier = fc.constantFrom('paused', 'disabled', 'unverified');
    const noun = fc.constantFrom('dashboard', 'summary', 'report', 'diff', 'widget');
    fc.assert(
      fc.property(patrol, adverb, qualifier, noun, (p, s, q, n) => {
        expect(scheduleClaims(`The ${p} runs ${s}, with a ${q} daytime ${n}.`)).toHaveLength(1);
        expect(scheduleClaims(`The ${p} runs ${s}, with the ${n} ${q}.`)).toHaveLength(1);
        expect(scheduleClaims(`The ${p} runs ${s}, ${q} by default.`)).toEqual([]);
        expect(scheduleClaims(`There are ${q} nightly ${p}.`)).toEqual([]);
      }),
      RUNS,
    );
  });

  it('Property 8b (seeded): schedule word and qualifier are matched to what they describe', () => {
    // Oracle written from Requirement 6.3 and 6.5, not from the lists under test.
    const patrol = fc.constantFrom('patrol', 'patrols', 'cron', 'Patrol');
    const adverb = fc.constantFrom('nightly', 'daily', 'every night', 'each night', 'on a schedule');
    const adjective = fc.constantFrom('nightly', 'daily', 'scheduled');
    const qualifier = fc.constantFrom('paused', 'disabled', 'not verified', 'unverified', 'did not verify', 'never verified', 'by hand', 'off by default');
    const joiner = fc.constantFrom('; ', ' \u2014 ', ' and ', ', but ', ' while ');
    const noun = fc.constantFrom('diff', 'summary', 'report', 'digest', 'dashboard');
    fc.assert(
      fc.property(patrol, adverb, adjective, qualifier, joiner, noun, (p, s, a, q, j, n) => {
        expect(scheduleClaims(`The ${p} runs ${s}${j}the dashboard is ${q}.`)).toHaveLength(1);
        // 6.5 after 6.7: a qualifier said of a patrol in another clause still excuses nothing.
        expect(scheduleClaims(`The ${p} runs ${s}${j}the ${p} is ${q}.`)).toHaveLength(1);
        expect(scheduleClaims(`The ${p} runs ${s} (${q}).`)).toEqual([]);
        expect(scheduleClaims(`The on-demand ${p} shows the ${a} ${n}.`)).toEqual([]);
        expect(scheduleClaims(`It runs ${a} keyboard-trap ${p}.`)).toHaveLength(1);
      }),
      RUNS,
    );
  });

  it('Property 8 (seeded): a sentence is reported exactly when it has a patrol word and a schedule word and no qualifier', () => {
    // The oracle is Requirement 6.1's word lists, written out here, not the lists under test (a dropped word must fail).
    const req61 = {
      patrol: ['patrol', 'patrols', 'cron'],
      schedule: ['nightly', 'scheduled', 'every night', 'each night', 'daily', 'on a schedule'],
      qualifier: ['paused', 'disabled', 'not verified', 'unverified', 'did not verify', 'never verified', 'by hand', 'off by default'],
    };
    const pick = (list) => fc.constantFrom(...list);
    const filler = fc.constantFrom('the', 'app', 'runs', 'with', 'a', 'haunted', 'dashboard', 'Crew', 'keyboard-trap', '(see #182)');
    const parts = fc.tuple(
      fc.array(filler, { maxLength: 6 }),
      fc.option(pick(req61.patrol), { nil: undefined }),
      fc.option(pick(req61.schedule), { nil: undefined }),
      fc.option(pick(req61.qualifier), { nil: undefined }),
    );
    fc.assert(
      fc.property(parts, fc.constantFrom(' | ', '. ', '\n- ', '\n\n'), fc.boolean(), ([fill, p, s, q], border, qualifierElsewhere) => {
        const claim = [...fill, p, s].filter(Boolean);
        const same = scheduleClaims(`${[...claim, q].filter(Boolean).join(' ')}.`);
        expect(same.length).toBe(p && s && !q ? 1 : 0);
        if (qualifierElsewhere && p && s && q) {
          // The qualifier sits behind a sentence border: the claim must still be reported.
          expect(scheduleClaims(`${claim.join(' ')}${border}${q}`)).toHaveLength(1);
        }
      }),
      RUNS,
    );
  });
});

describe('counts of repository files (Requirement 3)', () => {
  it('Property 5: hook and custom-agent counts in the Devpost draft are right', () => {
    const hooks = claimsAbout(DEVPOST, new RegExp(`(${WORD}) hooks`, 'g'));
    expect(hooks.length, 'DEVPOST: no "N hooks" claim found').toBeGreaterThan(0);
    for (const { m, line } of hooks) expect(words(m[1]), `DEVPOST:${line} "${m[0]}" vs ${hookCount} hooks in .kiro/hooks`).toBe(hookCount);
    const agents = claimsAbout(DEVPOST, new RegExp(`(${WORD}) custom agents`, 'g'));
    expect(agents.length, 'DEVPOST: no "N custom agents" claim found').toBeGreaterThan(0);
    for (const { m, line } of agents) expect(words(m[1]), `DEVPOST:${line} "${m[0]}" vs ${agentCount} agents`).toBe(agentCount);
  });
});

describe('the extractors (self-test)', () => {
  it('Property 6: number words, and the claim regexes find a claim in a sample and not in a clean one', () => {
    expect(words('five')).toBe(5);
    expect(words('7')).toBe(7);
    expect(words('Twelve')).toBe(12);
    expect(words('many')).toBeUndefined();
    expect(claimsAbout('x\nsix hooks and 3 hooks', /(\d+|[a-z]+) hooks/g).map((c) => [c.line, c.m[1]])).toEqual([[2, 'six'], [2, '3']]);
    expect(claimsAbout('784 key presses mapped', /\d+ key presses mapped/g)).toHaveLength(1);
    expect(claimsAbout('key presses mapped', /\d+ key presses mapped/g)).toHaveLength(0);
    expect(strippedTags('Recorded <date> by CI (<browser>); <N> mapped.')).toEqual(['<date>', '<browser>', '<N>']);
    expect(strippedTags('`Recorded <date>` and <https://x.y/> and <details>\n`a <b\nc>`')).toEqual([]);
    // Replay claims are tied to their sentence, whatever the numbers say (Codex #164 finding 2).
    const para = 'the trap is reproduced by a two-key replay; the fixed\npage **completes** \u2014 a seven-key replay \u2014 done';
    expect(paragraphClaims(para, /(\w+)-key replay/g).map((c) => replayTarget(c.before))).toEqual(['trap', 'fixed']);
    expect(replayTarget('nothing relevant')).toBeUndefined();
    // Every common duration form is found; the exploration bound and non-durations are not (finding 3).
    const found = (t) => durationClaims(t, 90).map((c) => c.m[0]);
    expect(found('an audit that took 24 seconds')).toEqual(['24 seconds']);
    expect(found('\u22486.4 s, 6.4s, 24-second, 6400 ms, 2 minutes')).toEqual(['6.4 s', '6.4s', '24-second', '6400 ms', '2 minutes']);
    expect(found('under a 90-second budget. 2.5 minutes, 5 presses, 40 states, 7 keys')).toEqual(['2.5 minutes']);
    // The bound is exempt only where its sentence is about the bound; a measured 90 s is a run-specific duration (Codex #164, 3428f75).
    expect(found('bounded at 40 macro states, 80 ring positions, depth 25 and 90 seconds per task, and the trace')).toEqual([]);
    expect(found('It is bounded: 40 states, depth 25, 90 s per task.\n**Bounded.** 40 states / 90 s. Next.')).toEqual([]);
    expect(found('`timeoutMs` is 90000 ms, so the 90 s limit applies.')).toEqual([]);
    expect(found('bounded at depth 25 and\n90 seconds per task')).toEqual([]);
    expect(found('an audit that took 90 seconds')).toEqual(['90 seconds']);
    expect(found('The bounded audit finished in 90 s.')).toEqual(['90 s']);
    expect(found('It ran for 90000 ms, well inside the budget.')).toEqual(['90000 ms']);
    expect(found('Done in 1.5 minutes.')).toEqual(['1.5 minutes']);
    expect(found('We waited 90 seconds. The budget is 90 seconds per task.')).toEqual(['90 seconds']);
    expect(found('the page loads after 90 s')).toEqual(['90 s']);
    expect(boundSeconds).toBe(90);
    for (const [label, file] of UI_LABELS) expect(read(file), `${file} no longer has the label "${label}"`).toContain(label);
    expect(found('the "For judges: 60-second tour" and 60-second runs')).toEqual(['60-second']);
    expect(hookCount).toBeGreaterThan(0);
    expect(agentCount).toBeGreaterThan(0);
  });
});
