import type { Graph, NodeId } from './types.js';

// Iterative Tarjan (no recursion, so an 80-node ring cannot overflow the stack). Root order is
// sorted and each component is sorted, so repeated runs compare equal as JSON. Components come out
// in reverse topological order, which is also the order classify reports rings in.
export function scc(g: Graph): NodeId[][] {
  const index = new Map<NodeId, number>();
  const low = new Map<NodeId, number>();
  const onStack = new Set<NodeId>();
  const stack: NodeId[] = [];
  const result: NodeId[][] = [];
  let counter = 0;

  for (const root of [...g.nodes].sort()) {
    if (index.has(root)) continue;

    const work: { v: NodeId; i: number }[] = [{ v: root, i: 0 }];
    index.set(root, counter);
    low.set(root, counter++);
    stack.push(root);
    onStack.add(root);

    while (work.length > 0) {
      const frame = work[work.length - 1]!;
      const edges = g.out.get(frame.v) ?? [];
      if (frame.i < edges.length) {
        const next = edges[frame.i++]!.to;
        if (!index.has(next)) {
          index.set(next, counter);
          low.set(next, counter++);
          stack.push(next);
          onStack.add(next);
          work.push({ v: next, i: 0 });
        } else if (onStack.has(next)) {
          low.set(frame.v, Math.min(low.get(frame.v)!, index.get(next)!));
        }
        continue;
      }

      work.pop();
      const parent = work[work.length - 1];
      if (parent) low.set(parent.v, Math.min(low.get(parent.v)!, low.get(frame.v)!));
      if (low.get(frame.v) === index.get(frame.v)) {
        const component: NodeId[] = [];
        let member: NodeId;
        do {
          member = stack.pop()!;
          onStack.delete(member);
          component.push(member);
        } while (member !== frame.v);
        result.push(component.sort());
      }
    }
  }

  return result;
}
