// Feature: focus-graph-core, Requirement 18, Properties 20-21: the schema mirrors the frozen contract
// (G-77, #176, #123 focus-graph-core open question 1)
//
// `types.ts` is frozen and `schema/trace.v1.json` claims to mirror it. The field maps below are
// checked against the contract by `tsc` (`satisfies`), and against the schema by this suite, so a
// change on either side fails one of `pnpm --filter @tabquest/core typecheck` or `test`.
import { readFileSync } from 'node:fs';
import { Ajv, type AnySchemaObject, type ValidateFunction } from 'ajv';
import fc from 'fast-check';
import { afterAll, describe, expect, it } from 'vitest';
import { core } from './index.js';
import type {
  DomSignature,
  Edge,
  ExploreBounds,
  Finding,
  FindingKind,
  FocusSnapshot,
  Key,
  NodeId,
  Predicate,
  TaskSpec,
  Trace,
} from './types.js';
import {
  RUNS,
  domSignatureArb,
  escapableRingArb,
  focusSnapshotArb,
  keyArb,
  predicateArb,
  trapRingArb,
} from './test-arbitraries.js';

// ---------------------------------------------------------------------------------------------
// Requirement 18.1-18.4: field maps checked by tsc against the contract.

/**
 * One entry per contract field: `true` = required and never `null`, `'nullable'` = required and may
 * be `null`. A field the contract makes optional needs `'optional'`, which no map below uses, so an
 * optional field fails `tsc` as well as a missing or an extra one.
 */
type Shape<T> = {
  [K in keyof T]-?: Partial<Pick<T, K>> extends Pick<T, K> ? 'optional' : null extends T[K] ? 'nullable' : true;
};
type FieldMap = Record<string, true | 'nullable'>;

type Rect = NonNullable<FocusSnapshot['rect']>;
type NodeEntry = Trace['nodes'][NodeId];
type Step = Trace['steps'][number];
type Stats = Trace['stats'];
type PredicateOf<T extends Predicate['type']> = Extract<Predicate, { type: T }>;

const TRACE = {
  schema: true, task: true, recordedAt: true, engine: true, browser: true, nodes: true,
  macros: true, edges: true, steps: true, findings: true, stats: true,
} satisfies Shape<Trace>;
const TASK = { id: true, title: true, startUrl: true, goal: true, keys: true, bounds: true } satisfies Shape<TaskSpec>;
const BOUNDS = { maxMacroStates: true, maxTabRing: true, maxDepth: true, timeoutMs: true } satisfies Shape<ExploreBounds>;
const FOCUS = {
  selector: true, role: 'nullable', name: true, tag: true, inDialog: 'nullable', rect: 'nullable',
  visibleFocus: true, isBody: true,
} satisfies Shape<FocusSnapshot>;
const RECT = { x: true, y: true, w: true, h: true } satisfies Shape<Rect>;
const SIGNATURE = { url: true, openDialogs: true, expanded: true, focusableHash: true } satisfies Shape<DomSignature>;
const NODE_ENTRY = { macro: true, focus: true } satisfies Shape<NodeEntry>;
const EDGE = { from: true, key: true, to: true } satisfies Shape<Edge>;
const STEP = { i: true, key: true, node: true, t: true } satisfies Shape<Step>;
const FINDING = { kind: true, nodes: true, container: 'nullable', replay: true, explanation: true } satisfies Shape<Finding>;
const STATS = { macroStates: true, nodes: true, presses: true, ms: true, truncated: true } satisfies Shape<Stats>;
const TEXT_VISIBLE = { type: true, text: true } satisfies Shape<PredicateOf<'textVisible'>>;
const URL_MATCHES = { type: true, pattern: true } satisfies Shape<PredicateOf<'urlMatches'>>;
const FOCUSED = { type: true, role: true, name: true } satisfies Shape<PredicateOf<'focused'>>;
const ALL = { type: true, of: true } satisfies Shape<PredicateOf<'all'>>;
const ANY = { type: true, of: true } satisfies Shape<PredicateOf<'any'>>;

const KEYS = { Tab: true, 'Shift+Tab': true, Enter: true, Space: true, Escape: true } satisfies Record<Key, true>;
const KINDS = {
  trap: true, blocked: true, 'intentional-loop': true, completed: true, 'focus-lost': true,
} satisfies Record<FindingKind, true>;
const PREDICATE_TYPES = {
  textVisible: true, urlMatches: true, focused: true, all: true, any: true,
} satisfies Record<Predicate['type'], true>;
const SCHEMA_TAG = { 'tabquest.trace/v1': true } satisfies Record<Trace['schema'], true>;
const ENGINE = { playwright: true } satisfies Record<Trace['engine'], true>;

// ---------------------------------------------------------------------------------------------
// The schema, compiled the way scripts/validate-traces.mjs compiles it for `pnpm check:schema`.

const schema = JSON.parse(
  readFileSync(new URL('../schema/trace.v1.json', import.meta.url), 'utf8'),
) as AnySchemaObject;
const defs = schema.definitions as Record<string, AnySchemaObject>;
const validateTrace: ValidateFunction = new Ajv({ allErrors: true }).compile(schema);
const subAjv = new Ajv({ allErrors: true });
/** Compiles a sub-schema with the root's `definitions`, so its `#/definitions/...` refs resolve. */
const compileSub = (sub: AnySchemaObject): ValidateFunction => subAjv.compile({ ...sub, definitions: defs });

const props = (s: AnySchemaObject): Record<string, AnySchemaObject> => s.properties as Record<string, AnySchemaObject>;
const predicateBranches = defs.predicate!.oneOf as AnySchemaObject[];
const predicateBranch = (type: string): AnySchemaObject => {
  const branch = predicateBranches.find((b) => {
    const tag = props(b).type!;
    return tag.const === type || (Array.isArray(tag.enum) && tag.enum.includes(type));
  });
  if (!branch) throw new Error(`schema has no predicate branch for type "${type}"`);
  return branch;
};
const rectObject = (props(defs.focus!).rect!.oneOf as AnySchemaObject[]).find((b) => b.type === 'object')!;

const OBJECTS: [string, FieldMap, AnySchemaObject][] = [
  ['Trace', TRACE, schema],
  ['TaskSpec', TASK, defs.task!],
  ['ExploreBounds', BOUNDS, defs.bounds!],
  ['FocusSnapshot', FOCUS, defs.focus!],
  ['FocusSnapshot.rect', RECT, rectObject],
  ['DomSignature (macros entry)', SIGNATURE, props(schema).macros!.additionalProperties as AnySchemaObject],
  ['nodes entry', NODE_ENTRY, props(schema).nodes!.additionalProperties as AnySchemaObject],
  ['Edge', EDGE, props(schema).edges!.items as AnySchemaObject],
  ['steps entry', STEP, props(schema).steps!.items as AnySchemaObject],
  ['Finding', FINDING, props(schema).findings!.items as AnySchemaObject],
  ['stats', STATS, props(schema).stats!],
  ['Predicate textVisible', TEXT_VISIBLE, predicateBranch('textVisible')],
  ['Predicate urlMatches', URL_MATCHES, predicateBranch('urlMatches')],
  ['Predicate focused', FOCUSED, predicateBranch('focused')],
  ['Predicate all', ALL, predicateBranch('all')],
  ['Predicate any', ANY, predicateBranch('any')],
];

const sorted = (xs: Iterable<string>): string[] => [...xs].sort();

describe('Requirement 18 - schema field lists match the frozen contract (G-77)', () => {
  it.each(OBJECTS)('%s: properties and required equal the contract fields (18.1)', (_name, fields, sub) => {
    expect(sub.additionalProperties).toBe(false);
    expect(sorted(Object.keys(props(sub)))).toEqual(sorted(Object.keys(fields)));
    expect(sorted(sub.required as string[])).toEqual(sorted(Object.keys(fields)));
  });

  it.each(OBJECTS)('%s: a field accepts null exactly when the contract allows null (18.3)', (_name, fields, sub) => {
    for (const [field, shape] of Object.entries(fields)) {
      expect({ field, acceptsNull: compileSub(props(sub)[field]!)(null) }).toEqual({
        field,
        acceptsNull: shape === 'nullable',
      });
    }
  });

  it('Key, FindingKind, Predicate type, schema and engine value sets equal the contract unions (18.4)', () => {
    expect(sorted(defs.key!.enum as string[])).toEqual(sorted(Object.keys(KEYS)));
    expect(sorted(props(props(schema).findings!.items as AnySchemaObject).kind!.enum as string[])).toEqual(
      sorted(Object.keys(KINDS)),
    );
    const tags = predicateBranches.flatMap((b) => {
      const tag = props(b).type!;
      return tag.const === undefined ? (tag.enum as string[]) : [tag.const as string];
    });
    expect(sorted(tags)).toEqual(sorted(Object.keys(PREDICATE_TYPES)));
    expect(tags.length).toBe(new Set(tags).size);
    expect([props(schema).schema!.const]).toEqual(Object.keys(SCHEMA_TAG));
    expect([props(schema).engine!.const]).toEqual(Object.keys(ENGINE));
  });
});

// ---------------------------------------------------------------------------------------------
// Property 20 generator: traces built to the contract and the schema-only constraints.

interface Shaped {
  nodes: Trace['nodes'];
  edges: Edge[];
  start: NodeId;
  goalNodes: Set<NodeId>;
}

/** Dense Tab-weighted graphs whose snapshots are dropped at random (edges may name unknown nodes). */
const sparseGraphArb: fc.Arbitrary<Shaped> = fc.integer({ min: 1, max: 7 }).chain((size) => {
  const idx = fc.integer({ min: 0, max: size - 1 });
  const key = fc.oneof(
    { weight: 5, arbitrary: fc.constantFrom<Key>('Tab', 'Shift+Tab') },
    { weight: 1, arbitrary: keyArb },
  );
  return fc
    .record({
      snapshots: fc.array(fc.option(focusSnapshotArb, { freq: 4 }), { minLength: size, maxLength: size }),
      edges: fc.array(fc.tuple(idx, key, idx), { maxLength: 3 * size }),
      start: idx,
      goals: fc.uniqueArray(idx, { maxLength: 2 }),
    })
    .map(({ snapshots, edges, start, goals }) => {
      const nodes: Trace['nodes'] = {};
      snapshots.forEach((focus, i) => {
        if (focus) nodes[`n${i}`] = { macro: i % 2 === 0 ? 'm' : 'm2', focus };
      });
      return {
        nodes,
        edges: edges.map(([from, k, to]) => ({ from: `n${from}`, key: k, to: `n${to}` })),
        start: `n${start}`,
        goalNodes: new Set(goals.map((g) => `n${g}`)),
      };
    });
});

const graphArb: fc.Arbitrary<Shaped> = fc.oneof(
  { weight: 3, arbitrary: sparseGraphArb },
  { weight: 1, arbitrary: fc.oneof(trapRingArb, escapableRingArb) },
);

const finite = (min?: number): fc.Arbitrary<number> =>
  fc.double({ noNaN: true, noDefaultInfinity: true, ...(min === undefined ? {} : { min }) });
const rectArb: fc.Arbitrary<FocusSnapshot['rect']> = fc.option(
  fc.record({ x: finite(), y: finite(), w: finite(0), h: finite(0) }),
  { nil: null },
);
const nestedPredicateArb: fc.Arbitrary<Predicate> = fc.oneof(
  predicateArb,
  fc.record({ type: fc.constantFrom('all' as const, 'any' as const), of: fc.array(predicateArb, { maxLength: 2 }) }),
);
const taskArb: fc.Arbitrary<TaskSpec> = fc.record({
  id: fc.stringMatching(/^[a-z0-9-]{1,12}$/),
  title: fc.string({ maxLength: 12 }),
  startUrl: fc.string({ maxLength: 12 }),
  goal: nestedPredicateArb,
  keys: fc.uniqueArray(keyArb, { minLength: 1, maxLength: 5 }),
  bounds: fc.record({
    maxMacroStates: fc.integer({ min: 1, max: 100 }),
    maxTabRing: fc.integer({ min: 1, max: 200 }),
    maxDepth: fc.integer({ min: 1, max: 50 }),
    timeoutMs: fc.integer({ min: 1, max: 600_000 }),
  }),
});

interface TraceCase {
  trace: Trace;
}

const seenKinds = new Map<FindingKind, number>(Object.keys(KINDS).map((k) => [k as FindingKind, 0]));
/** Only Property 20 counts kinds, so samples taken elsewhere cannot make its coverage check pass. */
let countKinds = false;

/**
 * Renames every node to `<macro>#<index>` with 8-hex-digit macro IDs (schema-only constraint 5),
 * gives each focus a `rect` (null or finite), and lets `classify` fill `findings` from the trace's
 * own graph, so the findings are exactly what core would hand the explorer.
 */
const traceArb: fc.Arbitrary<TraceCase> = fc
  .record({
    graph: graphArb,
    salt: fc.integer({ min: 0, max: 0x0fffffff }),
    signatures: fc.array(domSignatureArb, { minLength: 4, maxLength: 4 }),
    rects: fc.array(rectArb, { minLength: 16, maxLength: 16 }),
    task: taskArb,
    recordedAt: fc
      .date({ min: new Date('2000-01-01T00:00:00Z'), max: new Date('2099-12-31T23:59:59Z'), noInvalidDate: true })
      .map((d) => d.toISOString()),
    browser: fc.string({ maxLength: 10 }),
    stepPicks: fc.array(fc.tuple(keyArb, fc.nat(), finite(0)), { maxLength: 6 }),
    stats: fc.record({
      macroStates: fc.nat(100),
      nodes: fc.nat(500),
      presses: fc.nat(5000),
      ms: finite(0),
    }),
    truncated: fc.boolean(),
  })
  .map(({ graph, salt, signatures, rects, task, recordedAt, browser, stepPicks, stats, truncated }) => {
    const oldIds = [
      ...new Set<NodeId>([graph.start, ...Object.keys(graph.nodes), ...graph.edges.flatMap((e) => [e.from, e.to])]),
    ];
    const macroNames = [...new Set(oldIds.map((id) => graph.nodes[id]?.macro ?? 'm'))];
    const macroId = new Map(macroNames.map((name, i) => [name, (salt + i).toString(16).padStart(8, '0')]));
    const newId = new Map(oldIds.map((id, i) => [id, `${macroId.get(graph.nodes[id]?.macro ?? 'm')}#${i}`]));
    const rename = (id: NodeId): NodeId => newId.get(id)!;

    const nodes: Trace['nodes'] = {};
    oldIds.forEach((id, i) => {
      const entry = graph.nodes[id];
      if (entry) nodes[rename(id)] = { macro: macroId.get(entry.macro)!, focus: { ...entry.focus, rect: rects[i % rects.length]! } };
    });
    const macros: Trace['macros'] = {};
    macroNames.forEach((name, i) => {
      macros[macroId.get(name)!] = signatures[i % signatures.length]!;
    });
    const edges = graph.edges.map((e) => ({ from: rename(e.from), key: e.key, to: rename(e.to) }));
    const start = rename(graph.start);
    const goalNodes = new Set([...graph.goalNodes].map(rename));
    const ids = oldIds.map(rename);
    const steps = stepPicks.map(([key, pick, t], i) => ({ i: i + 1, key, node: ids[pick % ids.length]!, t }));
    const findings = core.classify(core.buildGraph(nodes, edges), start, goalNodes, nodes, truncated);
    if (countKinds) for (const f of findings) seenKinds.set(f.kind, seenKinds.get(f.kind)! + 1);

    const trace: Trace = {
      schema: 'tabquest.trace/v1',
      task,
      recordedAt,
      engine: 'playwright',
      browser,
      nodes,
      macros,
      edges,
      steps,
      findings,
      stats: { ...stats, truncated },
    };
    return { trace };
  });

const errorsOf = (v: ValidateFunction): string => JSON.stringify(v.errors?.slice(0, 3));

describe('Property 20 - contract-shaped traces and core findings are schema-valid (G-77, 18.5)', () => {
  afterAll(() => {
    // Non-vacuity: every finding kind went through the schema at least once.
    for (const [kind, count] of seenKinds) expect({ kind, count: count > 0 }).toEqual({ kind, count: true });
  });

  it(`the schema accepts every generated trace (${RUNS.numRuns} runs)`, () => {
    countKinds = true;
    fc.assert(
      fc.property(traceArb, ({ trace }) => {
        // A JSON round trip first: trace files are JSON, so validate what a file would hold.
        const asFile = JSON.parse(JSON.stringify(trace)) as unknown;
        expect(validateTrace(asFile), errorsOf(validateTrace)).toBe(true);
      }),
      RUNS,
    );
    countKinds = false;
  });
});

// ---------------------------------------------------------------------------------------------
// Property 21: every fixed-shape object rejects a missing and an unknown field.

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type JsonObject = { [k: string]: Json };

/** Paths (from the trace root) of every fixed-shape object: everything but the two open maps. */
function fixedObjectPaths(trace: JsonObject): (string | number)[][] {
  const out: (string | number)[][] = [];
  const walk = (value: Json, path: (string | number)[], openMap: boolean): void => {
    if (Array.isArray(value)) {
      value.forEach((v, i) => walk(v, [...path, i], false));
    } else if (value !== null && typeof value === 'object') {
      if (!openMap) out.push(path);
      for (const [k, v] of Object.entries(value)) {
        walk(v, [...path, k], path.length === 0 && (k === 'nodes' || k === 'macros'));
      }
    }
  };
  walk(trace, [], false);
  return out;
}

const at = (root: JsonObject, path: (string | number)[]): JsonObject =>
  path.reduce<Json>((v, p) => (v as Record<string | number, Json>)[p]!, root) as JsonObject;

describe('Property 21 - the schema rejects a missing or an unknown field at every level (G-77, 18.6)', () => {
  it(`deleting any one field, or adding __extra, at any fixed-shape object is rejected (${RUNS.numRuns} runs)`, () => {
    const pathsSeen = new Set<string>();
    fc.assert(
      fc.property(traceArb, ({ trace }) => {
        const json = JSON.parse(JSON.stringify(trace)) as JsonObject;
        // Every fixed-shape object, and every field of it, one mutation at a time.
        for (const path of fixedObjectPaths(json)) {
          pathsSeen.add(path.map((p) => (typeof p === 'number' ? '[]' : p)).join('/'));
          for (const field of [...Object.keys(at(json, path)), null]) {
            const copy = structuredClone(json);
            const target = at(copy, path);
            if (field === null) target.__extra = 1;
            else delete target[field];
            const what = field === null ? 'added __extra' : `deleted ${field}`;
            expect(validateTrace(copy), `${what} at /${path.join('/')}`).toBe(false);
          }
        }
      }),
      RUNS,
    );
    // Non-vacuity: the walk reached every kind of fixed-shape object the contract has.
    for (const shape of ['', 'task', 'task/bounds', 'task/goal', 'nodes/', 'edges/[]', 'steps/[]', 'findings/[]', 'stats']) {
      expect({ shape, seen: [...pathsSeen].some((p) => p === shape || (shape.endsWith('/') && p.startsWith(shape))) }).toEqual({ shape, seen: true });
    }
    expect([...pathsSeen].some((p) => p.endsWith('/focus/rect'))).toBe(true);
    expect([...pathsSeen].some((p) => p.startsWith('macros/'))).toBe(true);
    expect([...pathsSeen].some((p) => p.startsWith('task/goal/of/'))).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------
// Requirement 18.7: each schema-only constraint (design, "Schema-only constraints") rejects a value.

describe('Requirement 18.7 - each schema-only constraint rejects a violating value (G-77)', () => {
  const base = fc.sample(traceArb, { numRuns: 1, seed: RUNS.seed })[0]!.trace;
  const withNode = (t: Trace): Trace =>
    Object.keys(t.nodes).length > 0
      ? t
      : { ...t, nodes: { '0000000a#0': { macro: '0000000a', focus: focusSnapshotSample } } };
  const focusSnapshotSample: FocusSnapshot = {
    selector: 'body', role: null, name: '', tag: 'body', inDialog: null, rect: null, visibleFocus: true, isBody: true,
  };
  const valid = withNode({
    ...base,
    steps: [{ i: 1, key: 'Tab', node: 'x#0', t: 0 }],
    findings: [{ kind: 'blocked', nodes: [], container: null, replay: [], explanation: 'Blocked.' }],
  });
  const firstNode = Object.keys(valid.nodes)[0]!;

  const CASES: [string, (t: Trace) => unknown][] = [
    ['1. task.id outside [a-z0-9-]', (t) => ({ ...t, task: { ...t.task, id: 'Cursed_Checkout' } })],
    ['2. task.keys empty', (t) => ({ ...t, task: { ...t.task, keys: [] } })],
    ['2. task.keys with a duplicate', (t) => ({ ...t, task: { ...t.task, keys: ['Tab', 'Tab'] } })],
    ['3. a bound of 0', (t) => ({ ...t, task: { ...t.task, bounds: { ...t.task.bounds, maxDepth: 0 } } })],
    ['3. a fractional bound', (t) => ({ ...t, task: { ...t.task, bounds: { ...t.task.bounds, timeoutMs: 1.5 } } })],
    ['4. recordedAt not ISO', (t) => ({ ...t, recordedAt: 'Dec 3 2026' })],
    ['5. a nodes key without #<index>', (t) => ({ ...t, nodes: { ...t.nodes, n0: t.nodes[firstNode] } })],
    ['6. steps[].i of 0', (t) => ({ ...t, steps: [{ ...t.steps[0]!, i: 0 }] })],
    ['6. steps[].t below 0', (t) => ({ ...t, steps: [{ ...t.steps[0]!, t: -1 }] })],
    ['7. an empty explanation', (t) => ({ ...t, findings: [{ ...t.findings[0]!, explanation: '' }] })],
    ['8. stats.presses below 0', (t) => ({ ...t, stats: { ...t.stats, presses: -1 } })],
    ['8. fractional stats.nodes', (t) => ({ ...t, stats: { ...t.stats, nodes: 0.5 } })],
    ['8. stats.ms below 0', (t) => ({ ...t, stats: { ...t.stats, ms: -0.5 } })],
  ];

  it('the base trace is valid', () => {
    expect(validateTrace(valid), errorsOf(validateTrace)).toBe(true);
  });

  it.each(CASES)('%s is rejected', (_name, violate) => {
    expect(validateTrace(violate(valid))).toBe(false);
  });
});
