import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { kiroCore } from './core.js';
import {
  NUM_RUNS,
  bodyFocus,
  domSignatureArb,
  escapableRingArb,
  focus,
  pageRingWithExitArb,
  randomGraphArb,
  stackedDialogRingsArb,
  stackedLoopRingsArb,
  trapRingArb,
} from './test-arbitraries.js';
import type { DomSignature, Edge, Finding, FocusSnapshot, Graph, Key, NodeId, Trace } from './types.js';

const nodes = (spec: Record<string, FocusSnapshot>, macro = 'm'): Trace['nodes'] =>
  Object.fromEntries(Object.entries(spec).map(([id, snapshot]) => [id, { macro, focus: snapshot }]));

const closure = (g: Graph, from: NodeId): Set<NodeId> => {
  const seen = new Set<NodeId>([from]);
  const queue: NodeId[] = [from];
  for (let i = 0; i < queue.length; i++) {
    const node = queue[i]!;
    for (const edge of g.out.get(node) ?? []) {
      if (seen.has(edge.to)) continue;
      seen.add(edge.to);
      queue.push(edge.to);
    }
  }
  return seen;
};

const distance = (g: Graph, from: NodeId, to: NodeId): number | null => {
  if (from === to) return 0;
  const seen = new Set<NodeId>([from]);
  const queue: { node: NodeId; depth: number }[] = [{ node: from, depth: 0 }];
  for (let i = 0; i < queue.length; i++) {
    const { node, depth } = queue[i]!;
    for (const edge of g.out.get(node) ?? []) {
      if (seen.has(edge.to)) continue;
      if (edge.to === to) return depth + 1;
      seen.add(edge.to);
      queue.push({ node: edge.to, depth: depth + 1 });
    }
  }
  return null;
};

// The arbitrary keeps one edge per (from, key), so a key sequence names exactly one walk.
const walk = (g: Graph, from: NodeId, keys: Key[]): NodeId | null => {
  let current: NodeId | null = from;
  for (const key of keys) {
    if (current === null) return null;
    const edge: Edge | undefined = (g.out.get(current) ?? []).find((candidate) => candidate.key === key);
    current = edge ? edge.to : null;
  }
  return current;
};

interface CanonicalFinding {
  kind: Finding['kind'];
  container: string | null;
  nodes: NodeId[];
  replayLength: number;
}

// Verdicts are edge-order independent; replay is one of possibly several shortest paths, and
// Property 9 only pins its length under a shuffle, so compare that and not the exact keys.
const canonical = (findings: Finding[]): CanonicalFinding[] =>
  findings
    .map((finding) => ({
      kind: finding.kind,
      container: finding.container,
      nodes: [...finding.nodes].sort(),
      replayLength: finding.replay.length,
    }))
    .sort((a, b) =>
      `${a.kind}|${a.container ?? ''}|${a.nodes.join(',')}`.localeCompare(
        `${b.kind}|${b.container ?? ''}|${b.nodes.join(',')}`,
      ),
    );

// Changes exactly one field, guaranteeing a different JSON input.
const changedSignatureArb: fc.Arbitrary<{ base: DomSignature; changed: DomSignature }> = fc
  .tuple(
    domSignatureArb,
    fc.constantFrom('url', 'openDialogs', 'expanded', 'focusableHash'),
    fc.string({ maxLength: 5 }),
    fc.string({ maxLength: 5 }),
  )
  .map(([signature, field, first, second]) => {
    const base: DomSignature = {
      url: signature.url,
      openDialogs: [...signature.openDialogs],
      expanded: [...signature.expanded],
      focusableHash: signature.focusableHash,
    };
    const changed: DomSignature = {
      url: signature.url,
      openDialogs: [...signature.openDialogs],
      expanded: [...signature.expanded],
      focusableHash: signature.focusableHash,
    };
    switch (field) {
      case 'url':
        changed.url = `${signature.url}\u0000${first}`;
        break;
      case 'openDialogs':
        changed.openDialogs = [...signature.openDialogs, `x${first}`];
        break;
      case 'expanded':
        changed.expanded = [...signature.expanded, `y${second}`];
        break;
      case 'focusableHash':
        changed.focusableHash = `${signature.focusableHash}\u0000${second}`;
        break;
    }
    return { base, changed };
  });

const reorderedSignatureArb: fc.Arbitrary<{ base: DomSignature; reordered: DomSignature }> = fc
  .tuple(
    fc.uniqueArray(fc.string({ maxLength: 5 }), { minLength: 2, maxLength: 3 }),
    fc.uniqueArray(fc.string({ maxLength: 5 }), { minLength: 2, maxLength: 3 }),
  )
  .map(([dialogs, expanded]) => {
    const base: DomSignature = { url: '/order', openDialogs: dialogs, expanded, focusableHash: 'h' };
    const swap = (names: string[]): string[] => [names[1]!, names[0]!, ...names.slice(2)];
    return {
      base,
      reordered: { ...base, openDialogs: swap(dialogs), expanded: swap(expanded) },
    };
  });

const shuffledGraphArb = randomGraphArb.chain((random) =>
  fc
    .shuffledSubarray(random.edges, { minLength: random.edges.length, maxLength: random.edges.length })
    .map((edges) => ({ random, shuffledEdges: edges })),
);

describe('Property 1 — hash determinism and order sensitivity', () => {
  it(`is deterministic and always 8 lower-case hex characters (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(domSignatureArb, (signature) => {
        const copy: DomSignature = {
          url: signature.url,
          openDialogs: [...signature.openDialogs],
          expanded: [...signature.expanded],
          focusableHash: signature.focusableHash,
        };
        expect(kiroCore.stateHash(signature)).toBe(kiroCore.stateHash(copy));
        expect(kiroCore.stateHash(signature)).toMatch(/^[0-9a-f]{8}$/);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it(`changes when any field changes (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(changedSignatureArb, ({ base, changed }) => {
        expect(base).not.toEqual(changed);
        expect(kiroCore.stateHash(base)).not.toBe(kiroCore.stateHash(changed));
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it(`is sensitive to list order (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(reorderedSignatureArb, ({ base, reordered }) => {
        expect(kiroCore.stateHash(base)).not.toBe(kiroCore.stateHash(reordered));
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('keeps the canonical vectors for golden traces', () => {
    expect(kiroCore.stateHash({ url: '/cursed-checkout/', openDialogs: [], expanded: [], focusableHash: '' })).toBe('48ec060c');
    expect(
      kiroCore.stateHash({ url: '/cursed-checkout/', openDialogs: ['Join the Coven'], expanded: [], focusableHash: 'abc123' }),
    ).toBe('57ffcde0');
    expect(kiroCore.stateHash({ url: '/x', openDialogs: ['a', 'b'], expanded: [], focusableHash: 'h' })).toBe('d7486e7f');
    expect(kiroCore.stateHash({ url: '/x', openDialogs: ['b', 'a'], expanded: [], focusableHash: 'h' })).toBe('63fd9dd7');
  });
});

describe('Property 2 — SCC equals mutual reachability', () => {
  it(`agrees with brute-force reachability and partitions the node set (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(randomGraphArb, ({ nodes: traceNodes, edges }) => {
        const g = kiroCore.buildGraph(traceNodes, edges);
        const components = kiroCore.scc(g);
        const componentOf = new Map<NodeId, number>();
        components.forEach((component, index) => component.forEach((node) => componentOf.set(node, index)));

        const flat = components.flat();
        expect(new Set(flat).size).toBe(flat.length);
        expect(new Set(flat)).toEqual(g.nodes);
        for (const component of components) expect(component).toEqual([...component].sort());

        const all = [...g.nodes].sort();
        for (const u of all) {
          const reachableFromU = closure(g, u);
          for (const v of all) {
            const sameComponent = componentOf.get(u) === componentOf.get(v);
            const mutuallyReachable = reachableFromU.has(v) && closure(g, v).has(u);
            expect(sameComponent).toBe(mutuallyReachable);
          }
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

describe('Property 3 — an escapable dialog ring is never a trap', () => {
  it(`reports intentional-loop with the shared dialog (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(escapableRingArb, (ringCase) => {
        const g = kiroCore.buildGraph(ringCase.nodes, ringCase.edges);
        const findings = kiroCore.classify(g, ringCase.start, ringCase.goalNodes, ringCase.nodes, false);
        const ringNodes = new Set(ringCase.ring);

        for (const finding of findings) {
          if (finding.kind === 'trap') expect(finding.nodes.some((node) => ringNodes.has(node))).toBe(false);
        }
        const loop = findings.find((finding) => finding.kind === 'intentional-loop');
        expect(loop?.container).toBe(ringCase.dialog);
        expect(loop?.nodes.some((node) => ringNodes.has(node))).toBe(true);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it(`Property 7 — a <body> vertex in the ring does not vote on inDialog (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(
        escapableRingArb.filter((ringCase) => ringCase.hasBody),
        (ringCase) => {
          const g = kiroCore.buildGraph(ringCase.nodes, ringCase.edges);
          const findings = kiroCore.classify(g, ringCase.start, ringCase.goalNodes, ringCase.nodes, false);
          expect(findings.map((finding) => finding.kind)).not.toContain('trap');
          const loop = findings.find((finding) => finding.kind === 'intentional-loop');
          expect(loop?.container).toBe(ringCase.dialog);
          expect(loop?.nodes).toContain('ringBody');
          expect(ringCase.nodes.ringBody?.focus.isBody).toBe(true);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });
});

describe('Property 6 — an observed qualifying exit beats a trap', () => {
  it(`a non-dialog ring with an exit is never a trap (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(pageRingWithExitArb, (pageRing) => {
        const g = kiroCore.buildGraph(pageRing.nodes, pageRing.edges);
        const findings = kiroCore.classify(g, pageRing.start, new Set(), pageRing.nodes, false);
        const ring = new Set(pageRing.ring);
        for (const finding of findings) {
          if (finding.kind === 'trap') expect(finding.nodes.some((node) => ring.has(node))).toBe(false);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

describe('One trap per dialog container', () => {
  it(`collapses macro-state rings sharing a container (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(stackedDialogRingsArb, (stacked) => {
        const g = kiroCore.buildGraph(stacked.nodes, stacked.edges);
        const findings = kiroCore.classify(g, stacked.start, new Set(), stacked.nodes, false);
        const traps = findings.filter((finding) => finding.kind === 'trap');

        expect(traps).toHaveLength(1);
        expect(traps[0]!.container).toBe(stacked.container);
        // One whole witness ring, not a union across SCCs: nodes[0] is where the replay lands.
        expect(stacked.rings.map((ring) => ring.join('\u0000'))).toContain(traps[0]!.nodes.join('\u0000'));
        expect(traps[0]!.replay).toEqual(['Tab', 'Enter']);
        expect(kiroCore.shortestReplay(g, stacked.start, traps[0]!.nodes[0]!)).toEqual(traps[0]!.replay);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

describe('One intentional-loop per dialog container', () => {
  it(`collapses macro-state rings sharing a container (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(stackedLoopRingsArb, (stacked) => {
        const g = kiroCore.buildGraph(stacked.nodes, stacked.edges);
        const findings = kiroCore.classify(g, stacked.start, new Set(), stacked.nodes, false);
        const loops = findings.filter((finding) => finding.kind === 'intentional-loop');

        expect(loops).toHaveLength(1);
        expect(loops[0]!.container).toBe(stacked.container);
        expect(stacked.rings.map((ring) => ring.join('\u0000'))).toContain(loops[0]!.nodes.join('\u0000'));
        expect(loops[0]!.replay).toEqual(['Tab', 'Enter']);
        expect(kiroCore.shortestReplay(g, stacked.start, loops[0]!.nodes[0]!)).toEqual(loops[0]!.replay);
        expect(findings.filter((finding) => finding.kind === 'trap')).toEqual([]);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

describe('Property 4 — every trap replay reproduces the ring', () => {
  it(`walks the replay from start into the trap's nodes (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(randomGraphArb, trapRingArb, (random, trapCase) => {
        const g = kiroCore.buildGraph(random.nodes, random.edges);
        const findings = kiroCore.classify(g, random.start, random.goalNodes, random.nodes, false);
        for (const trap of findings.filter((finding) => finding.kind === 'trap')) {
          const landing = walk(g, random.start, trap.replay);
          expect(landing).not.toBeNull();
          expect(trap.nodes).toContain(landing);
        }

        // A graph that definitely contains a trap, so the walk is checked on every run.
        const trapGraph = kiroCore.buildGraph(trapCase.nodes, trapCase.edges);
        const trapFindings = kiroCore.classify(
          trapGraph,
          trapCase.start,
          trapCase.goalNodes,
          trapCase.nodes,
          false,
        ).filter((finding) => finding.kind === 'trap');
        expect(trapFindings).toHaveLength(1);
        const trap = trapFindings[0]!;
        expect(trap.replay).toEqual(['Tab', 'Enter']);
        expect(trap.container).toBe(trapCase.dialog);
        const landing = walk(trapGraph, trapCase.start, trap.replay);
        expect(landing).not.toBeNull();
        expect(trap.nodes).toContain(landing);
        expect(trapCase.ring).toContain(landing);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

describe('Property 5 — truncation is never a verdict', () => {
  it(`yields no trap and no blocked when truncated (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(randomGraphArb, ({ nodes: traceNodes, edges, start, goalNodes }) => {
        const g = kiroCore.buildGraph(traceNodes, edges);
        const findings = kiroCore.classify(g, start, goalNodes, traceNodes, true);
        expect(findings.some((finding) => finding.kind === 'trap' || finding.kind === 'blocked')).toBe(false);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

describe('Property 8 — completion is a shortest path', () => {
  it(`completed.replay length equals the BFS distance to the nearest goal (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(randomGraphArb, ({ nodes: traceNodes, edges, start, goalNodes }) => {
        const g = kiroCore.buildGraph(traceNodes, edges);
        const findings = kiroCore.classify(g, start, goalNodes, traceNodes, false);
        const completed = findings.filter((finding) => finding.kind === 'completed');
        const reachable = closure(g, start);
        const reachableGoals = [...goalNodes].filter((node) => reachable.has(node));

        if (reachableGoals.length > 0) {
          expect(completed).toHaveLength(1);
          const nearest = Math.min(...reachableGoals.map((node) => distance(g, start, node)!));
          expect(completed[0]!.replay.length).toBe(nearest);
          expect(goalNodes.has(completed[0]!.nodes[0]!)).toBe(true);
        } else {
          expect(completed).toHaveLength(0);
          expect(findings.map((finding) => finding.kind)).toContain('blocked');
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

describe('Property 7 (design Property 10) — findings are deterministic and edge-order independent', () => {
  it(`same input gives equal findings; a shuffled edge array gives equal verdicts (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(shuffledGraphArb, ({ random, shuffledEdges }) => {
        const g = kiroCore.buildGraph(random.nodes, random.edges);
        const first = kiroCore.classify(g, random.start, random.goalNodes, random.nodes, false);
        const second = kiroCore.classify(g, random.start, random.goalNodes, random.nodes, false);
        expect(second).toEqual(first);

        const shuffledGraph = kiroCore.buildGraph(random.nodes, shuffledEdges);
        const shuffled = kiroCore.classify(shuffledGraph, random.start, random.goalNodes, random.nodes, false);
        expect(canonical(shuffled)).toEqual(canonical(first));
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

describe('Property 9 — shortestReplay agrees with BFS distance', () => {
  it(`returns a real shortest walk or null (${NUM_RUNS} runs)`, () => {
    fc.assert(
      fc.property(randomGraphArb, fc.nat(), ({ nodes: traceNodes, edges, start }, rawTarget) => {
        const g = kiroCore.buildGraph(traceNodes, edges);
        const targets = [...g.nodes].sort();
        const target = targets[rawTarget % targets.length]!;

        const replay = kiroCore.shortestReplay(g, start, target);
        const expected = distance(g, start, target);
        if (expected === null) {
          expect(replay).toBeNull();
        } else {
          expect(replay).not.toBeNull();
          expect(replay!.length).toBe(expected);
          expect(walk(g, start, replay!)).toBe(target);
        }
        expect(kiroCore.shortestReplay(g, start, start)).toEqual([]);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

describe('Regressions #4 and #15', () => {
  const page: Edge[] = [
    { from: 'a', key: 'Tab', to: 'b' },
    { from: 'b', key: 'Tab', to: 'a' },
    { from: 'b', key: 'Enter', to: 'd1' },
    { from: 'd1', key: 'Tab', to: 'd2' },
    { from: 'd2', key: 'Tab', to: 'd1' },
  ];

  it('#4: a truncated graph never yields a trap', () => {
    const traceNodes = nodes({
      a: focus('a'),
      b: focus('b'),
      d1: focus('Email', 'Join the Coven', 'textbox'),
      d2: focus('Join', 'Join the Coven'),
    });
    const findings = kiroCore.classify(kiroCore.buildGraph(traceNodes, page), 'a', new Set(), traceNodes, true);
    expect(findings.map((finding) => finding.kind)).not.toContain('trap');
  });

  it('#4: an observed Escape to a dead-end macro is intentional-loop, not a trap', () => {
    const traceNodes = nodes({
      a: focus('a'),
      b: focus('b'),
      d1: focus('Email', 'Coven', 'textbox'),
      d2: focus('Join', 'Coven'),
      x: focus('x'),
    });
    const edges = [...page, { from: 'd1', key: 'Escape', to: 'x' } as Edge];
    const findings = kiroCore.classify(kiroCore.buildGraph(traceNodes, edges), 'a', new Set(), traceNodes, false);
    expect(findings.map((finding) => finding.kind)).toContain('intentional-loop');
    expect(findings.map((finding) => finding.kind)).not.toContain('trap');
  });

  it('#15: a native dialog ring that tabs through <body> stays intentional, container from non-body nodes', () => {
    const traceNodes = nodes({
      a: focus('a'),
      b: focus('Change familiar'),
      d1: focus('Confirm', 'Familiar'),
      d2: focus('Cancel', 'Familiar'),
      body: bodyFocus,
    });
    const edges: Edge[] = [
      { from: 'a', key: 'Tab', to: 'b' },
      { from: 'b', key: 'Tab', to: 'a' },
      { from: 'b', key: 'Enter', to: 'd1' },
      { from: 'd1', key: 'Tab', to: 'd2' },
      { from: 'd2', key: 'Tab', to: 'body' },
      { from: 'body', key: 'Tab', to: 'd1' },
      { from: 'd2', key: 'Shift+Tab', to: 'd1' },
      { from: 'd1', key: 'Escape', to: 'b' },
    ];
    const findings = kiroCore.classify(kiroCore.buildGraph(traceNodes, edges), 'a', new Set(), traceNodes, false);
    expect(findings.map((finding) => finding.kind)).not.toContain('trap');
    expect(findings.find((finding) => finding.kind === 'intentional-loop')?.container).toBe('Familiar');
  });
});
