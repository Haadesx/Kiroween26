import type { Edge, Graph, NodeId, Trace } from './types.js';

// Adjacency keeps input order. Edge endpoints that are missing from `nodes` still join the graph:
// the explorer may probe a state it later drops, and a partial trace must yield fewer findings, not
// a crash. Duplicates are kept (the explorer already de-duplicates by from+key+to).
export function buildGraph(nodes: Trace['nodes'], edges: Edge[]): Graph {
  const out = new Map<NodeId, Edge[]>();
  const all = new Set<NodeId>(Object.keys(nodes));
  for (const edge of edges) {
    all.add(edge.from);
    all.add(edge.to);
    const list = out.get(edge.from) ?? [];
    list.push(edge);
    out.set(edge.from, list);
  }
  return { out, nodes: all };
}
