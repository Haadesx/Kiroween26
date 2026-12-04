import fc from 'fast-check';
import type { Finding, FindingKind, Key, NodeId, Trace } from '@tabquest/core';

/**
 * fast-check arbitrary for whole traces. Imported only by `*.test.ts(x)` files, like
 * `syntheticTrace.ts`, so it never reaches the bundle.
 *
 * The shapes are the awkward ones real recordings produce: several macros, empty and
 * whitespace-heavy names, body nodes, nodes without a visible focus ring, findings over arbitrary
 * node subsets, zero steps, and (with low weight) a step whose node is missing from `trace.nodes`,
 * which is what the "print the node id" fallback exists for.
 */

export const KEYS: readonly Key[] = ['Tab', 'Shift+Tab', 'Enter', 'Space', 'Escape'];
export const KINDS: readonly FindingKind[] = ['trap', 'blocked', 'intentional-loop', 'completed', 'focus-lost'];

/** A node id that is never recorded in `trace.nodes`. */
export const MISSING_NODE: NodeId = 'ghost#9';

/** Seed used when `FC_SEED` is unset, so every CI run checks the same 200 cases. */
export const DEFAULT_SEED = 20261204;

/**
 * Reads `FC_SEED` from the environment. Through `globalThis` because this package is typed with
 * `vite/client` only (no Node types), and Vitest runs these files in Node where `process` exists.
 */
function seedFromEnv(): number {
  const raw = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.FC_SEED;
  if (raw === undefined || raw.trim() === '') return DEFAULT_SEED;
  const seed = Number(raw);
  // fast-check takes a 32-bit integer seed; reject anything else rather than silently reseeding.
  if (!Number.isInteger(seed) || seed < -0x80000000 || seed > 0xffffffff) {
    throw new Error(
      `FC_SEED must be a 32-bit integer, got "${raw}". Unset it to use the default seed ${DEFAULT_SEED}.`,
    );
  }
  return seed;
}

/**
 * Shared options for every `fc.assert` in the web tests: 200 runs (testing steering) and a pinned
 * seed, so two runs of the suite exercise identical cases. Without a seed fast-check seeds from
 * `Date.now()`.
 *
 * - Reproduce a failure: fast-check prints `{ seed: S, path: "P" }` with the counter-example. Run
 *   with `FC_SEED=S`, and to jump straight to the shrunk case pass `{ ...RUNS, path: 'P' }` to that
 *   one `fc.assert` locally (do not commit the path).
 * - Explore other cases: `FC_SEED=<any 32-bit integer> pnpm --filter @tabquest/web test`
 *   (PowerShell: `$env:FC_SEED=123; pnpm --filter @tabquest/web test`).
 */
export const RUNS = { numRuns: 200, seed: seedFromEnv() } as const;

const keyArb = fc.constantFrom(...KEYS);

const nameArb = fc.oneof(
  fc.constantFrom('', 'Checkout', 'Email', 'Join', '  Remove   Ghost\tLantern ', 'Gift-wrap in cobwebs (+2 galleons)'),
  fc.string({ maxLength: 40 }),
);

const rectArb = fc.option(
  fc.record({
    x: fc.integer({ min: 0, max: 900 }),
    y: fc.integer({ min: 0, max: 900 }),
    w: fc.integer({ min: 1, max: 200 }),
    h: fc.integer({ min: 1, max: 60 }),
  }),
  { nil: null },
);

const nodeSpecArb = fc.record({
  macro: fc.integer({ min: 0, max: 2 }),
  name: nameArb,
  role: fc.constantFrom<string | null>('button', 'link', 'textbox', 'combobox', null),
  tag: fc.constantFrom('button', 'a', 'input', 'select'),
  inDialog: fc.constantFrom<string | null>(null, 'Coven'),
  visibleFocus: fc.boolean(),
  // Body nodes are rare in a recording (the start state, a removed control), so weight them low.
  isBody: fc.oneof({ weight: 4, arbitrary: fc.constant(false) }, { weight: 1, arbitrary: fc.constant(true) }),
  rect: rectArb,
  selector: fc.constantFrom('', '#a', '#b', '#c', 'body'),
});

export interface TraceShape {
  nodeCount: { min: number; max: number };
  stepCount: { min: number; max: number };
  findingCount: { min: number; max: number };
}

const DEFAULT_SHAPE: TraceShape = {
  nodeCount: { min: 1, max: 8 },
  stepCount: { min: 0, max: 12 },
  findingCount: { min: 0, max: 3 },
};

export function traceArb(shape: Partial<TraceShape> = {}): fc.Arbitrary<Trace> {
  const { nodeCount, stepCount, findingCount } = { ...DEFAULT_SHAPE, ...shape };
  return fc
    .array(nodeSpecArb, { minLength: nodeCount.min, maxLength: nodeCount.max })
    .chain((specs) => {
      // Ids follow the recorder's `${macro}#${focusIndex}` shape, dense per macro.
      const perMacro = new Map<number, number>();
      const ids = specs.map((spec) => {
        const index = perMacro.get(spec.macro) ?? 0;
        perMacro.set(spec.macro, index + 1);
        return `m${spec.macro}#${index}`;
      });
      const nodeRef = fc.integer({ min: 0, max: ids.length - 1 }).map((index) => ids[index] ?? MISSING_NODE);
      const stepNode = fc.oneof(
        { weight: 12, arbitrary: nodeRef },
        { weight: 1, arbitrary: fc.constant(MISSING_NODE) },
      );
      const finding = fc.record({
        kind: fc.constantFrom(...KINDS),
        nodes: fc.uniqueArray(nodeRef, { minLength: 1, maxLength: Math.min(3, ids.length) }),
        container: fc.constantFrom<string | null>(null, 'Coven'),
        replay: fc.array(keyArb, { maxLength: 6 }),
      });
      return fc.record({
        specs: fc.constant(specs),
        ids: fc.constant(ids),
        steps: fc.array(fc.record({ node: stepNode, key: keyArb }), {
          minLength: stepCount.min,
          maxLength: stepCount.max,
        }),
        edges: fc.array(
          fc.record({ from: nodeRef, key: fc.constantFrom<Key>('Tab', 'Enter', 'Escape'), to: nodeRef }),
          {
            maxLength: 6,
          },
        ),
        findings: fc.array(finding, { minLength: findingCount.min, maxLength: findingCount.max }),
        truncated: fc.boolean(),
      });
    })
    .map(({ specs, ids, steps, edges, findings, truncated }) => {
      const nodes: Trace['nodes'] = {};
      const macros: Trace['macros'] = {};
      specs.forEach((spec, index) => {
        const macro = `m${spec.macro}`;
        macros[macro] ??= {
          url: spec.macro === 2 ? '/cursed-checkout/confirmation/' : '/cursed-checkout/',
          openDialogs: spec.inDialog === null ? [] : [spec.inDialog],
          expanded: [],
          focusableHash: `hash${spec.macro}`,
        };
        nodes[ids[index] ?? MISSING_NODE] = {
          macro,
          focus: {
            selector: spec.selector,
            role: spec.role,
            name: spec.name,
            tag: spec.tag,
            inDialog: spec.inDialog,
            rect: spec.rect,
            visibleFocus: spec.visibleFocus,
            isBody: spec.isBody,
          },
        };
      });
      // Explanations are unique so a test can tell which finding a sentence came from.
      const withText: Finding[] = findings.map((entry, index) => ({
        ...entry,
        explanation: `Finding ${index + 1}: ${entry.kind} evidence.`,
      }));
      return {
        schema: 'tabquest.trace/v1',
        task: {
          id: 'cursed-checkout',
          title: 'Generated task',
          startUrl: '/cursed-checkout/',
          goal: { type: 'textVisible', text: 'Order placed' },
          keys: [...KEYS],
          bounds: { maxMacroStates: 40, maxTabRing: 80, maxDepth: 25, timeoutMs: 90000 },
        },
        recordedAt: '2026-12-02T00:00:00.000Z',
        engine: 'playwright',
        browser: 'generated',
        nodes,
        macros,
        edges,
        steps: steps.map((step, index) => ({ i: index + 1, key: step.key, node: step.node, t: index * 120 })),
        findings: withText,
        stats: {
          macroStates: Object.keys(macros).length,
          nodes: ids.length,
          presses: steps.length,
          ms: steps.length * 120,
          truncated,
        },
      } satisfies Trace;
    });
}
