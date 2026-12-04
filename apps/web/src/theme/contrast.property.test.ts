import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { RUNS } from '../trace/traceArbitrary';
import { composite, contrastRatio, luminance, parseColor, type Rgba } from './contrast';

// ui-contrast Properties 1-4 (G-82): the WCAG maths every other contrast check rests on.

const channel = fc.integer({ min: 0, max: 255 });
const opaque = fc.record({ r: channel, g: channel, b: channel, a: fc.constant(1) });
const alpha = fc.integer({ min: 0, max: 1000 }).map((n) => n / 1000);
const BLACK: Rgba = { r: 0, g: 0, b: 0, a: 1 };
const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 };
const hex2 = (n: number): string => n.toString(16).padStart(2, '0');

describe('Property 1: ratio range and symmetry (Req 1.1)', () => {
  it('lies in [1, 21], is symmetric, and is 1 for a colour against itself', () => {
    fc.assert(
      fc.property(opaque, opaque, (a, b) => {
        const ab = contrastRatio(a, b);
        expect(ab).toBeGreaterThanOrEqual(1);
        expect(ab).toBeLessThanOrEqual(21 + 1e-9);
        expect(ab).toBeCloseTo(contrastRatio(b, a), 12);
        expect(contrastRatio(a, a)).toBeCloseTo(1, 12);
      }),
      RUNS,
    );
  });

  it('is exactly 21 for black against white', () => {
    expect(contrastRatio(BLACK, WHITE)).toBeCloseTo(21, 12);
  });
});

describe('Property 2: luminance is monotone per channel (Req 1.2)', () => {
  it('never decreases when one channel increases', () => {
    fc.assert(
      fc.property(
        opaque,
        fc.constantFrom<'r' | 'g' | 'b'>('r', 'g', 'b'),
        fc.integer({ min: 1, max: 255 }),
        (color, key, delta) => {
          const raised = { ...color, [key]: Math.min(255, color[key] + delta) };
          expect(luminance(raised)).toBeGreaterThanOrEqual(luminance(color));
        },
      ),
      RUNS,
    );
  });

  it('weights green above red above blue (one step of each from black)', () => {
    const l = (c: Partial<Rgba>): number => luminance({ ...BLACK, ...c });
    expect(l({ g: 255 })).toBeGreaterThan(l({ r: 255 }));
    expect(l({ r: 255 })).toBeGreaterThan(l({ b: 255 }));
  });
});

describe('Property 3: parsing round-trips (Req 1.3)', () => {
  it('reads #rrggbb, rgb() and rgba() back to the same channels', () => {
    fc.assert(
      fc.property(opaque, alpha, (c, a) => {
        expect(parseColor(`#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`)).toEqual(c);
        expect(parseColor(`#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`.toUpperCase())).toEqual(c);
        expect(parseColor(`rgb(${c.r}, ${c.g}, ${c.b})`)).toEqual(c);
        expect(parseColor(`rgba(${c.r}, ${c.g}, ${c.b}, ${a})`)).toEqual({ ...c, a });
        expect(parseColor(`rgb(${c.r} ${c.g} ${c.b} / ${a * 100}%)`)?.a).toBeCloseTo(a, 9);
      }),
      RUNS,
    );
  });

  it('doubles each digit of #rgb and #rgba', () => {
    const nibble = fc.integer({ min: 0, max: 15 });
    fc.assert(
      fc.property(nibble, nibble, nibble, nibble, (r, g, b, a) => {
        const d = (n: number): string => n.toString(16);
        expect(parseColor(`#${d(r)}${d(g)}${d(b)}`)).toEqual({ r: r * 17, g: g * 17, b: b * 17, a: 1 });
        expect(parseColor(`#${d(r)}${d(g)}${d(b)}${d(a)}`)?.a).toBeCloseTo((a * 17) / 255, 12);
      }),
      RUNS,
    );
  });

  it('returns null for text that is not an accepted colour form', () => {
    const notColour = fc.string({ maxLength: 12 }).filter((s) => !/^\s*(#|rgb|transparent)/i.test(s));
    fc.assert(
      fc.property(notColour, (s) => {
        expect(parseColor(s)).toBeNull();
      }),
      RUNS,
    );
    for (const bad of ['#12', '#12345', '#ggg', 'red', 'hsl(0 0% 0%)', 'rgb(1, 2)', 'currentcolor'])
      expect(parseColor(bad)).toBeNull();
    // Malformed rgb() arguments: a bad number, a second slash, too few or too many channels.
    for (const bad of [
      'rgb(1a, 2, 3)',
      'rgba(1, 2, 3, x)',
      'rgb(1 2 3 / 0.5 / 0.6)',
      'rgb(1, 2, 3, 4, 5)',
      'rgb(1, 2, 3, )',
      'rgb(1 2 3 4 / 0.5)',
    ])
      expect(parseColor(bad)).toBeNull();
  });

  it('returns null for rgb() when one argument is not a number', () => {
    const channel = fc.integer({ min: 0, max: 255 }).map(String);
    const junk = fc.constantFrom('x', 'a', '-', '#', 'px', 'e');
    fc.assert(
      fc.property(fc.array(channel, { minLength: 4, maxLength: 4 }), fc.nat(3), junk, (args, at, bad) => {
        const broken = args.map((v, i) => (i === at ? v + bad : v));
        expect(parseColor(`rgba(${broken.join(', ')})`)).toBeNull();
      }),
      RUNS,
    );
    expect(parseColor('transparent')).toEqual({ r: 0, g: 0, b: 0, a: 0 });
  });
});

describe('Property 4: compositing (Req 1.4)', () => {
  it('is opaque, keeps the ends at alpha 1 and 0, and lies between the inputs', () => {
    fc.assert(
      fc.property(opaque, opaque, alpha, (top, bottom, a) => {
        const out = composite({ ...top, a }, bottom);
        expect(out.a).toBe(1);
        for (const k of ['r', 'g', 'b'] as const) {
          expect(out[k]).toBeGreaterThanOrEqual(Math.min(top[k], bottom[k]) - 1e-9);
          expect(out[k]).toBeLessThanOrEqual(Math.max(top[k], bottom[k]) + 1e-9);
        }
        expect(composite({ ...top, a: 1 }, bottom)).toEqual(top);
        expect(composite({ ...top, a: 0 }, bottom)).toEqual(bottom);
      }),
      RUNS,
    );
  });

  it('weights the top by its alpha', () => {
    expect(composite({ r: 255, g: 255, b: 255, a: 0.25 }, BLACK).r).toBeCloseTo(63.75, 9);
  });
});
