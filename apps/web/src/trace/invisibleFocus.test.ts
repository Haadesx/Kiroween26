import { describe, expect, it } from 'vitest';
import { hasInvisibleFocus, invisibleFocusNodes } from './invisibleFocus';
import { syntheticTrace } from './syntheticTrace';

describe('invisibleFocusNodes', () => {
  it('reports controls focused without a visible indicator and skips the body', () => {
    const trace = syntheticTrace([
      { name: '', tag: 'body', role: null, isBody: true, visibleFocus: false },
      { name: 'Remove Ghost Lantern', role: 'button', visibleFocus: false },
      { name: 'Checkout', role: 'button', visibleFocus: true },
    ]);

    expect(invisibleFocusNodes(trace)).toEqual([
      {
        node: 'synthetic#1',
        name: 'Remove Ghost Lantern',
        role: 'button',
        tag: 'button',
        firstStep: 2,
        rect: null,
      },
    ]);
  });

  it('orders by first step and puts nodes no step reaches last', () => {
    const trace = syntheticTrace(
      [
        { name: 'Later', visibleFocus: false },
        { name: 'Unvisited', visibleFocus: false },
        { name: 'Earlier', visibleFocus: false },
      ],
      [2, 0],
    );

    expect(invisibleFocusNodes(trace).map((entry) => [entry.name, entry.firstStep])).toEqual([
      ['Earlier', 1],
      ['Later', 2],
      ['Unvisited', null],
    ]);
  });

  it('returns an empty list for a trace where every control shows focus', () => {
    const trace = syntheticTrace([
      { name: '', tag: 'body', role: null, isBody: true, visibleFocus: false },
      { name: 'Checkout', visibleFocus: true },
    ]);

    expect(invisibleFocusNodes(trace)).toEqual([]);
  });
});

describe('hasInvisibleFocus', () => {
  const focus = (overrides: Partial<{ visibleFocus: boolean; isBody: boolean }>) =>
    ({
      selector: '#x',
      role: 'button',
      name: 'X',
      tag: 'button',
      inDialog: null,
      rect: null,
      visibleFocus: true,
      isBody: false,
      ...overrides,
    }) as const;

  it('is true only for a real control without a visible indicator', () => {
    expect(hasInvisibleFocus(focus({ visibleFocus: false }))).toBe(true);
    expect(hasInvisibleFocus(focus({ visibleFocus: true }))).toBe(false);
    expect(hasInvisibleFocus(focus({ visibleFocus: false, isBody: true }))).toBe(false);
    expect(hasInvisibleFocus(undefined)).toBe(false);
  });
});
