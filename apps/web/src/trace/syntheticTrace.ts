import type { Key, Trace } from '@tabquest/core';

/**
 * Builds a small, hand-written Trace for unit tests. Imported only by `*.test.ts(x)` files, so
 * it never reaches the bundle; it exists because the bundled sample trace has no control without
 * a visible focus indicator, and the real case only appears once golden traces exist.
 */
export interface SyntheticFocus {
  name?: string;
  role?: string | null;
  tag?: string;
  visibleFocus?: boolean;
  isBody?: boolean;
  inDialog?: string | null;
  rect?: { x: number; y: number; w: number; h: number } | null;
  /** Macro (DOM state) name, so a test can model a navigation into a different URL. Defaults to 'synthetic'. */
  macro?: string;
  /** URL recorded for that macro. */
  url?: string;
  /** Override the recorded selector, e.g. to model one control seen in several DOM states. */
  selector?: string;
}

export function syntheticTrace(focuses: SyntheticFocus[], visit?: number[], keys?: Key[]): Trace {
  const nodes: Trace['nodes'] = {};
  const macros: Trace['macros'] = {};
  focuses.forEach((focus, index) => {
    const macro = focus.macro ?? 'synthetic';
    macros[macro] ??= {
      url: focus.url ?? '/cursed-checkout/',
      openDialogs: [],
      expanded: [],
      focusableHash: 'deadbeef',
    };
    nodes[`synthetic#${index}`] = {
      macro,
      focus: {
        selector: focus.selector ?? `#node-${index}`,
        role: focus.role === undefined ? 'button' : focus.role,
        name: focus.name ?? `Control ${index}`,
        tag: focus.tag ?? 'button',
        inDialog: focus.inDialog ?? null,
        rect: focus.rect ?? null,
        visibleFocus: focus.visibleFocus ?? true,
        isBody: focus.isBody ?? false,
      },
    };
  });

  const visited = visit ?? focuses.map((_, index) => index);
  const steps: Trace['steps'] = visited.map((nodeIndex, stepIndex) => ({
    i: 0,
    key: keys?.[stepIndex] ?? ('Tab' as Key),
    node: `synthetic#${nodeIndex}`,
    t: 0,
  }));
  steps.forEach((step, index) => {
    step.i = index + 1;
  });

  return {
    schema: 'tabquest.trace/v1',
    task: {
      id: 'cursed-checkout',
      title: 'Synthetic task',
      startUrl: '/cursed-checkout/',
      goal: { type: 'textVisible', text: 'Order placed' },
      keys: ['Tab'],
      bounds: { maxMacroStates: 40, maxTabRing: 80, maxDepth: 25, timeoutMs: 90000 },
    },
    recordedAt: '2026-12-02T00:00:00.000Z',
    engine: 'playwright',
    browser: 'synthetic',
    nodes,
    macros,
    edges: [],
    steps,
    findings: [],
    stats: { macroStates: 1, nodes: focuses.length, presses: steps.length, ms: steps.length * 120, truncated: false },
  };
}
