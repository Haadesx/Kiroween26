import { describe, expect, it } from 'vitest';
import { hasInvisibleFocus, invisibleFocusNodes } from './invisibleFocus';
import { syntheticTrace } from './syntheticTrace';
import cursedGolden from '../../../../traces/golden/cursed-checkout.trace.json';
import type { Trace } from '@tabquest/core';

const goldenCursed = cursedGolden as Trace;

describe('invisibleFocusNodes', () => {
  it('reports controls focused without a visible indicator and skips the body', () => {
    const trace = syntheticTrace([
      { name: '', tag: 'body', role: null, isBody: true, visibleFocus: false },
      { name: 'Remove Ghost Lantern', role: 'button', visibleFocus: false },
      { name: 'Checkout', role: 'button', visibleFocus: true },
    ]);

    expect(invisibleFocusNodes(trace)).toEqual([
      {
        nodes: ['synthetic#1'],
        key: '/cursed-checkout/\u0000#node-1',
        url: '/cursed-checkout/',
        name: 'Remove Ghost Lantern',
        role: 'button',
        tag: 'button',
        firstStep: 2,
        rect: null,
      },
    ]);
  });

  it('counts one control once even when several macro states recorded it', () => {
    const trace = syntheticTrace([
      { name: 'Gift-wrap in cobwebs', selector: '#gift-wrap', visibleFocus: false, macro: 'one' },
      { name: 'Checkout', selector: '#checkout', visibleFocus: true, macro: 'one' },
      { name: 'Gift-wrap in cobwebs', selector: '#gift-wrap', visibleFocus: false, macro: 'two' },
      { name: 'Gift-wrap in cobwebs', selector: '#gift-wrap', visibleFocus: false, macro: 'three' },
    ]);

    const controls = invisibleFocusNodes(trace);

    expect(controls).toHaveLength(1);
    expect(controls[0]?.key).toBe('/cursed-checkout/\u0000#gift-wrap');
    expect(controls[0]?.nodes).toEqual(['synthetic#0', 'synthetic#2', 'synthetic#3']);
    expect(controls[0]?.firstStep).toBe(1);
  });

  it('counts the golden cursed trace as one control, not one per macro state', () => {
    const controls = invisibleFocusNodes(goldenCursed);

    expect(controls).toHaveLength(1);
    expect(controls[0]?.key).toBe('/cursed-checkout/\u0000#gift-wrap');
    expect(controls[0]?.name).toBe('Gift-wrap in cobwebs (+2 galleons)');
    expect(controls[0]?.nodes.length).toBeGreaterThan(1);
  });

  it('falls back to role and name when a selector is missing', () => {
    const trace = syntheticTrace([
      { name: 'Gift-wrap', role: 'checkbox', selector: '', visibleFocus: false, macro: 'one' },
      { name: 'Gift-wrap', role: 'checkbox', selector: '', visibleFocus: false, macro: 'two' },
    ]);

    const controls = invisibleFocusNodes(trace);

    expect(controls).toHaveLength(1);
    expect(controls[0]?.key).toBe('/cursed-checkout/\u0000checkbox\u0000Gift-wrap');
  });

  it('orders by first step and puts controls no step reaches last', () => {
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

describe('control identity is scoped to the recorded page', () => {
  it('keeps two controls that share a selector on different routes apart', () => {
    const trace = syntheticTrace([
      { name: 'Continue', selector: '#continue', visibleFocus: false, macro: 'checkout', url: '/checkout' },
      { name: 'Continue', selector: '#continue', visibleFocus: false, macro: 'confirmation', url: '/confirmation' },
    ]);

    const controls = invisibleFocusNodes(trace);

    expect(controls).toHaveLength(2);
    expect(controls.map((entry) => entry.url)).toEqual(['/checkout', '/confirmation']);
    expect(controls.map((entry) => entry.key)).toEqual(['/checkout\u0000#continue', '/confirmation\u0000#continue']);
  });

  it('still folds the same selector across macro states of one route', () => {
    const trace = syntheticTrace([
      { name: 'Continue', selector: '#continue', visibleFocus: false, macro: 'a', url: '/checkout' },
      { name: 'Continue', selector: '#continue', visibleFocus: false, macro: 'b', url: '/checkout' },
    ]);

    const controls = invisibleFocusNodes(trace);

    expect(controls).toHaveLength(1);
    expect(controls[0]?.nodes).toEqual(['synthetic#0', 'synthetic#1']);
  });

  it('scopes the role and name fallback to the route too', () => {
    const trace = syntheticTrace([
      { name: 'Continue', role: 'link', selector: '', visibleFocus: false, macro: 'checkout', url: '/checkout' },
      {
        name: 'Continue',
        role: 'link',
        selector: '',
        visibleFocus: false,
        macro: 'confirmation',
        url: '/confirmation',
      },
    ]);

    expect(invisibleFocusNodes(trace)).toHaveLength(2);
  });
});
