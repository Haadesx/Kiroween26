import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { kiroCore as c } from './core.js';
import { expectedScenarios } from './expected.js';
import { scenario } from './scenarios.js';
import type { Scenario } from './scenarios.js';
import type { Trace } from './types.js';

const classify = (s: Scenario) => {
  const graph = c.buildGraph(s.nodes, s.edges);
  return c.classify(graph, s.start, s.goals, s.nodes, s.truncated);
};

describe('core', () => {
  it('flags a dialog with no exit as a trap', () => {
    const findings = classify(scenario('dialog with no exit is a trap'));
    expect(findings.filter((finding) => finding.kind === 'trap')).toEqual([
      expect.objectContaining({ container: 'Join the Coven', replay: ['Tab', 'Enter'] }),
    ]);
  });

  it('calls an escapable dialog loop intentional, never a trap', () => {
    const kinds = classify(scenario('escapable dialog loop is intentional')).map((finding) => finding.kind);
    expect(kinds).toContain('intentional-loop');
    expect(kinds).not.toContain('trap');
  });

  it('does not assert a trap on a truncated graph (#4)', () => {
    const kinds = classify(scenario('truncated graph never asserts a trap')).map((finding) => finding.kind);
    expect(kinds).not.toContain('trap');
  });

  it('requires recovery after an observed Escape to an isolated control', () => {
    const kinds = classify(scenario('observed Escape to a dead-end focus does not prove recovery')).map(
      (finding) => finding.kind,
    );
    expect(kinds).toContain('trap');
    expect(kinds).not.toContain('intentional-loop');
  });

  it('keeps a native dialog ring that tabs through <body> intentional (#15)', () => {
    const findings = classify(scenario('native dialog ring through body is intentional'));
    expect(findings.map((finding) => finding.kind)).not.toContain('trap');
    expect(findings.find((finding) => finding.kind === 'intentional-loop')?.container).toBe('Familiar');
  });

  it('reports completed with the shortest replay', () => {
    const done = classify(scenario('completed carries the shortest replay')).find(
      (finding) => finding.kind === 'completed',
    );
    expect(done?.replay).toEqual(['Tab', 'Enter', 'Tab']);
  });

  it('hashes signatures deterministically and evaluates predicates', () => {
    const s = scenario('hash and predicate scenario');
    expect(c.stateHash(s.sig)).toBe(c.stateHash({ ...s.sig }));
    expect(c.evaluate(s.predicate, s.context)).toBe(true);
  });

  it('reproduces the pinned graph and updated verdicts for the seven scenarios', () => {
    for (const expected of expectedScenarios) {
      const s = scenario(expected.scenario);
      const graph = c.buildGraph(s.nodes, s.edges);

      expect(c.stateHash(s.sig)).toBe(expected.hash);
      expect([...graph.nodes].sort()).toEqual(expected.graphNodes);
      expect([...graph.out].map(([from, edges]) => ({ from, edges }))).toEqual(expected.adjacency);
      expect(c.scc(graph)).toEqual(expected.components);
      expect(c.classify(graph, s.start, s.goals, s.nodes, s.truncated)).toEqual(expected.findings);
      expect(
        [...graph.nodes]
          .sort()
          .map((to) => ({ to, keys: c.shortestReplay(graph, s.start, to) })),
      ).toEqual(expected.replay);
      expect(c.evaluate(s.predicate, s.context)).toBe(expected.evaluation);
    }
  });

  it('preserves the dialog trap witness and blocked verdict from the sample trace', () => {
    const trace = JSON.parse(
      readFileSync(new URL('../../../traces/sample/cursed.sample.trace.json', import.meta.url), 'utf8'),
    ) as Trace;
    // The explorer records the first focus position of the first macro; the sample never satisfies
    // its goal, so goalNodes is empty and the recorded blocked verdict is part of the fixture.
    const page = Object.keys(trace.macros)[0]!;
    const start = `${page}#0`;
    expect(trace.nodes[start]).toBeDefined();
    // This hand-authored sample predates recording Tab from the page back to body.
    const graph = c.buildGraph(trace.nodes, [...trace.edges, { from: `${page}#5`, key: 'Tab', to: start }]);
    const findings = c.classify(graph, start, new Set(), trace.nodes, trace.stats.truncated, trace.macros);
    const witness = ({ kind, nodes, container, replay }: Trace['findings'][number]) => ({ kind, nodes, container, replay });
    expect(findings.map(witness)).toEqual(trace.findings.map(witness));
  });
});
