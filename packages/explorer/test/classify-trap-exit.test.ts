// Regression for the canonical trap definition (GOAL Decision 2026-12-02): a ring with a qualifying
// exit — Escape, or Enter/Space on a button or link — is not a trap, even when that exit lands on a
// dead end. This is what stopped the cart-removal page rings being reported as extra AT1 traps.
import { describe, expect, it } from 'vitest';
import { core } from '@tabquest/core';
import type { Edge, FocusSnapshot, Key, NodeId, Trace } from '@tabquest/core';

function focus(selector: string, role: string | null): FocusSnapshot {
  return {
    selector,
    role,
    name: selector,
    tag: role === 'button' ? 'button' : role === 'link' ? 'a' : 'div',
    inDialog: null,
    rect: { x: 0, y: 0, w: 10, h: 10 },
    visibleFocus: true,
    isBody: false,
  };
}

function node(macro: string, selector: string, role: string | null): Trace['nodes'][NodeId] {
  return { macro, focus: focus(selector, role) };
}

/**
 * A page with its own top-level ring (top#0/top#1), and a second ring (ring#0/ring#1) reached by a
 * probe. The second ring has one leaving edge whose key and source role decide whether it is a trap.
 */
function graphWithRingExit(exitKey: Key, exitRole: string): { nodes: Trace['nodes']; edges: Edge[] } {
  const nodes: Trace['nodes'] = {
    'start#0': node('start', 'body', null),
    'top#0': node('top', '#open', 'button'),
    'top#1': node('top', '#logo', 'link'),
    'ring#0': node('ring', '#checkout', exitRole),
    'ring#1': node('ring', '#skip', 'link'),
    'dead#0': node('dead', '#cart', null),
  };
  const edges: Edge[] = [
    { from: 'start#0', key: 'Tab', to: 'top#0' },
    { from: 'top#0', key: 'Tab', to: 'top#1' },
    { from: 'top#1', key: 'Tab', to: 'top#0' },
    { from: 'top#0', key: 'Enter', to: 'ring#0' },
    { from: 'ring#0', key: 'Tab', to: 'ring#1' },
    { from: 'ring#1', key: 'Tab', to: 'ring#0' },
    { from: 'ring#0', key: exitKey, to: 'dead#0' },
  ];
  return { nodes, edges };
}

function classify(exitKey: Key, exitRole: string): ReturnType<typeof core.classify> {
  const { nodes, edges } = graphWithRingExit(exitKey, exitRole);
  return core.classify(core.buildGraph(nodes, edges), 'start#0', new Set(), nodes, false);
}

describe('canonical trap definition', () => {
  it('does not call a ring a trap when Enter on a button leaves it for a dead end', () => {
    expect(classify('Enter', 'button').map((finding) => finding.kind)).not.toContain('trap');
  });

  it('does not call a ring a trap when Space on a link leaves it', () => {
    expect(classify('Space', 'link').map((finding) => finding.kind)).not.toContain('trap');
  });

  it('still calls a closed ring a trap when the only exit is a non-qualifying key on a non-control', () => {
    // Enter on a textbox into a dead end does not save the ring.
    const trap = classify('Enter', 'textbox').find((finding) => finding.kind === 'trap');
    expect(trap?.container).toBeNull();
    expect(trap?.nodes).toEqual(['ring#0', 'ring#1']);
  });
});
