import type { Graph, Key, NodeId } from './types.js';

export interface BfsStep {
  prev: NodeId;
  key: Key;
}

/** BFS parents from `from`; `null` marks the source. One traversal order for the whole package. */
export type BfsParents = Map<NodeId, BfsStep | null>;

export function bfsFrom(g: Graph, from: NodeId): BfsParents {
  const seen: BfsParents = new Map([[from, null]]);
  const queue: NodeId[] = [from];
  for (let q = 0; q < queue.length; q++) {
    const node = queue[q]!;
    for (const edge of g.out.get(node) ?? []) {
      if (seen.has(edge.to)) continue;
      seen.set(edge.to, { prev: node, key: edge.key });
      queue.push(edge.to);
    }
  }
  return seen;
}

export function shortestReplay(g: Graph, from: NodeId, to: NodeId): Key[] | null {
  const seen = bfsFrom(g, from);
  if (!seen.has(to)) return null;

  const keys: Key[] = [];
  for (let step = seen.get(to); step; step = seen.get(step.prev)) keys.push(step.key);
  return keys.reverse();
}
