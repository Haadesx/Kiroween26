/**
 * WCAG 2.x contrast maths for the ui-contrast tests (G-82, `.kiro/specs/ui-contrast`).
 *
 * Pure and dependency-free so the Vitest token test and the Playwright walk share one definition.
 * Nothing in the shipped app imports it.
 */

/** An sRGB colour with 0-255 channels and alpha in [0, 1]. */
export interface Rgba {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const RGB_FN = /^rgba?\((.*)\)$/i;
const CHANNEL = /^[\d.]+$/;
const ALPHA = /^[\d.]+%?$/;

/**
 * Split the arguments of `rgb()` / `rgba()`: three channels separated by commas or spaces, then an
 * optional alpha after a comma or a slash. Returns `null` for any other shape.
 */
function rgbArguments(inner: string): { channels: string[]; alpha: string | undefined } | null {
  const [channelText = '', alphaText, extra] = inner.split('/');
  if (extra !== undefined) return null;
  const channels = channelText.trim().split(/[\s,]+/);
  let alpha = alphaText?.trim();
  if (alpha === undefined && channels.length === 4) alpha = channels.pop();
  if (channels.length !== 3 || !channels.every((c) => CHANNEL.test(c))) return null;
  if (alpha !== undefined && !ALPHA.test(alpha)) return null;
  return { channels, alpha };
}

/**
 * Parse `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb(...)`, `rgba(...)` and `transparent`.
 * Returns `null` for anything else, so a caller can report an unmeasurable colour instead of guessing.
 */
export function parseColor(text: string): Rgba | null {
  const value = text.trim();
  if (value.toLowerCase() === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  const hex = HEX.exec(value);
  if (hex) {
    let digits = hex[1] ?? '';
    if (digits.length <= 4) digits = [...digits].map((d) => d + d).join('');
    const channel = (i: number): number => Number.parseInt(digits.slice(i, i + 2), 16);
    return { r: channel(0), g: channel(2), b: channel(4), a: digits.length === 8 ? channel(6) / 255 : 1 };
  }
  const inner = RGB_FN.exec(value)?.[1];
  const rgb = inner === undefined ? null : rgbArguments(inner);
  if (rgb) {
    const alphaText = rgb.alpha;
    let a = 1;
    if (alphaText !== undefined)
      a = alphaText.endsWith('%') ? Number.parseFloat(alphaText) / 100 : Number.parseFloat(alphaText);
    const clamp = (n: number, max: number): number => Math.min(max, Math.max(0, n));
    return {
      r: clamp(Number(rgb.channels[0]), 255),
      g: clamp(Number(rgb.channels[1]), 255),
      b: clamp(Number(rgb.channels[2]), 255),
      a: clamp(a, 1),
    };
  }
  return null;
}

/** Source-over compositing of `top` on an opaque `bottom`. The result is opaque. */
export function composite(top: Rgba, bottom: Rgba): Rgba {
  const mix = (t: number, b: number): number => t * top.a + b * (1 - top.a);
  return { r: mix(top.r, bottom.r), g: mix(top.g, bottom.g), b: mix(top.b, bottom.b), a: 1 };
}

function linear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG 2.x relative luminance of an opaque colour, in [0, 1]. Alpha is ignored. */
export function luminance(color: Rgba): number {
  return 0.2126 * linear(color.r) + 0.7152 * linear(color.g) + 0.0722 * linear(color.b);
}

/** WCAG 2.x contrast ratio, in [1, 21]. Symmetric in its arguments. */
export function contrastRatio(a: Rgba, b: Rgba): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** WCAG 1.4.3 text minimum (normal text). */
export const TEXT_MIN = 4.5;
/** WCAG 1.4.3 large text and 1.4.11 non-text contrast (focus rings, control edges). */
export const NON_TEXT_MIN = 3;
