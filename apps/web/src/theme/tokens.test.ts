import { describe, expect, it } from 'vitest';
import { contrastRatio, NON_TEXT_MIN, parseColor, TEXT_MIN, type Rgba } from './contrast';

// ui-contrast Properties 5-7 (G-82): the theme tokens in base.css, read from the file itself.
// Read with node:fs, not `?raw`: Vitest does not process CSS here, so a `?raw` import is ''.
// The web package is typed without Node types, hence the narrow local type.
const specifier: string = 'node:fs';
const fs = (await import(/* @vite-ignore */ specifier)) as { readFileSync(path: URL, encoding: 'utf8'): string };
const css = fs.readFileSync(new URL('./base.css', import.meta.url), 'utf8');

type Theme = 'default' | 'high contrast';
type Kind = 'text' | 'non-text';
interface Pair {
  readonly themes: readonly Theme[];
  readonly kind: Kind;
  readonly fg: string;
  readonly bg: string;
  readonly where: string;
}

const BOTH: readonly Theme[] = ['default', 'high contrast'];

/** The drawn pairs of design.md, written from the stylesheets (not generated from the token list). */
const PAIRS: readonly Pair[] = [
  { themes: BOTH, kind: 'text', fg: '--ink', bg: '--paper', where: 'body text and controls' },
  { themes: BOTH, kind: 'text', fg: '--ink', bg: '--paper-deep', where: 'hovered button or select' },
  {
    themes: ['default'],
    kind: 'text',
    fg: '--ink',
    bg: '--highlight',
    where: 'current trace line, selection',
  },
  { themes: BOTH, kind: 'text', fg: '--ink-soft', bg: '--paper', where: 'labels, hints, banner, step numbers' },
  { themes: BOTH, kind: 'text', fg: '--red', bg: '--paper', where: 'trap heading and stamp' },
  { themes: BOTH, kind: 'text', fg: '--violet', bg: '--paper', where: 'warded stamp' },
  { themes: BOTH, kind: 'text', fg: '--paper', bg: '--ink', where: 'primary and pressed buttons' },
  { themes: BOTH, kind: 'text', fg: '--ink', bg: '--manila', where: 'folder-tab section labels' },
  { themes: BOTH, kind: 'text', fg: '--desk-ink', bg: '--desk', where: 'header, footer, page text on the desk' },
  { themes: BOTH, kind: 'text', fg: '--desk-ink', bg: '--desk-raised', where: 'top of the desk gradient' },
  { themes: BOTH, kind: 'text', fg: '--desk-soft', bg: '--desk', where: 'banner under the logo' },
  { themes: BOTH, kind: 'text', fg: '--desk-soft', bg: '--desk-raised', where: 'banner, top of the desk gradient' },
  { themes: ['high contrast'], kind: 'text', fg: '--paper', bg: '--highlight', where: 'current Possess tile' },
  { themes: BOTH, kind: 'non-text', fg: '--focus', bg: '--paper', where: 'focus ring on the sheets' },
  { themes: BOTH, kind: 'non-text', fg: '--focus-desk', bg: '--desk', where: 'focus ring in header, footer, skip link' },
  { themes: BOTH, kind: 'non-text', fg: '--focus-desk', bg: '--desk-raised', where: 'desk focus ring, gradient top' },
  { themes: BOTH, kind: 'non-text', fg: '--desk-soft', bg: '--desk', where: 'edge of the high-contrast switch' },
  { themes: BOTH, kind: 'non-text', fg: '--ink', bg: '--paper', where: 'button and select edges' },
  { themes: BOTH, kind: 'non-text', fg: '--ink', bg: '--paper-deep', where: 'edge of a hovered control' },
  { themes: ['default'], kind: 'non-text', fg: '--focus', bg: '--highlight', where: 'current maze tile stroke' },
  {
    themes: ['high contrast'],
    kind: 'non-text',
    fg: '--amber',
    bg: '--paper',
    where: 'current maze tile stroke, wisp halo',
  },
];

/** The body of the first rule whose selector is exactly `selector`. */
function block(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`base.css has no "${selector} {" block`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

/** `--name: #hex;` declarations of one block. Other values are kept as text so a non-hex token fails loudly. */
function declarations(body: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const match of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out.set(match[1] ?? '', (match[2] ?? '').trim());
  return out;
}

const rootTokens = declarations(block(':root'));
const contrastOverrides = declarations(block(":root[data-theme='high-contrast']"));
const THEMES: Record<Theme, Map<string, string>> = {
  default: rootTokens,
  'high contrast': new Map([...rootTokens, ...contrastOverrides]),
};

function color(theme: Theme, token: string): Rgba {
  const value = THEMES[theme].get(token);
  if (value === undefined) throw new Error(`${token} is not declared in base.css (${theme} theme)`);
  if (!/^#[0-9a-f]{3,8}$/i.test(value)) throw new Error(`${token} is "${value}", not a hex colour (${theme} theme)`);
  const parsed = parseColor(value);
  if (parsed === null || parsed.a !== 1)
    throw new Error(`${token} is "${value}", not an opaque hex colour (${theme} theme)`);
  return parsed;
}

const ratio = (theme: Theme, fg: string, bg: string): number => contrastRatio(color(theme, fg), color(theme, bg));

describe('Property 6: the tokens the pairs use exist (Req 2.1, 2.4)', () => {
  it('parses both theme blocks of base.css', () => {
    expect(rootTokens.size).toBeGreaterThanOrEqual(10);
    expect([...contrastOverrides.keys()]).toEqual(
      expect.arrayContaining(['--paper', '--ink', '--focus', '--highlight']),
    );
  });

  it('declares every token of the table as an opaque hex colour in each theme it is used', () => {
    for (const pair of PAIRS)
      for (const theme of pair.themes)
        for (const token of [pair.fg, pair.bg]) expect(() => color(theme, token)).not.toThrow();
  });

  it('fails on a token that is missing (the guard is not a skip)', () => {
    expect(() => color('default', '--no-such-token')).toThrow(/not declared/);
    expect(() => color('default', '--font-mono')).toThrow(/not a hex colour/);
  });
});

describe('Property 5: every drawn pair meets its minimum (Req 2.2, 2.3)', () => {
  const rows = PAIRS.flatMap((pair) => pair.themes.map((theme) => ({ ...pair, theme })));
  it.each(rows)('$theme: $fg on $bg ($kind, $where)', ({ theme, kind, fg, bg }) => {
    const min = kind === 'text' ? TEXT_MIN : NON_TEXT_MIN;
    const value = ratio(theme, fg, bg);
    expect(
      value,
      `${fg} on ${bg} in the ${theme} theme is ${value.toFixed(2)}:1, needs ${min}:1`,
    ).toBeGreaterThanOrEqual(min);
  });

  it('the one excluded pair really is unreadable, so its overrides are needed', () => {
    // design.md: high-contrast --ink on --highlight is 1:1; every such place overrides the text to white.
    // (Link hover stopped using --highlight in #189, so its override went with it.)
    expect(ratio('high contrast', '--ink', '--highlight')).toBeCloseTo(1, 9);
    expect(css).toMatch(
      /:root\[data-theme='high-contrast'\] \.trace-list li\[aria-current='step'\][^{]*\{\s*color: #ffffff;/,
    );
    expect(css).toMatch(/:root\[data-theme='high-contrast'\] ::selection \{\s*background: #000000;\s*color: #ffffff;/);
  });
});

/**
 * Figures stated in base.css comments (Req 4.2). `text` must appear verbatim. The desk figures are checked on
 * --desk-raised, the lightest (lowest-contrast) end of the desk gradient behind the header.
 */
const STATED: readonly { text: string; theme: Theme; fg: string; bg: string; figure: string }[] = [
  { text: 'ink 15:1', theme: 'default', fg: '--ink', bg: '--paper', figure: '15' },
  { text: 'soft ink 7:1', theme: 'default', fg: '--ink-soft', bg: '--paper', figure: '7' },
  { text: 'red 6.6:1', theme: 'default', fg: '--red', bg: '--paper', figure: '6.6' },
  { text: 'violet 7:1', theme: 'default', fg: '--violet', bg: '--paper', figure: '7' },
  { text: 'ochre focus ring 5.6:1', theme: 'default', fg: '--focus', bg: '--paper', figure: '5.6' },
  { text: 'Ochre on paper (5.6:1)', theme: 'default', fg: '--focus', bg: '--paper', figure: '5.6' },
  { text: 'desk ink 14:1', theme: 'default', fg: '--desk-ink', bg: '--desk-raised', figure: '14' },
  { text: 'soft desk ink 7.8:1', theme: 'default', fg: '--desk-soft', bg: '--desk-raised', figure: '7.8' },
  { text: 'the pale amber focus ring 11:1', theme: 'default', fg: '--focus-desk', bg: '--desk-raised', figure: '11' },
  { text: 'pale lamp amber (11:1)', theme: 'default', fg: '--focus-desk', bg: '--desk-raised', figure: '11' },
  {
    text: "Dark amber keeps the maze's focus hue in high contrast: 6.6:1 on white.",
    theme: 'high contrast',
    fg: '--amber',
    bg: '--paper',
    figure: '6.6',
  },
];

describe('Property 7: the stated figures are the computed ratios (Req 4.1, 4.2)', () => {
  it.each(STATED)('"$text"', ({ text, theme, fg, bg, figure }) => {
    expect(css, `base.css no longer says "${text}"`).toContain(text);
    const decimals = figure.includes('.') ? 1 : 0;
    const computed = ratio(theme, fg, bg).toFixed(decimals);
    expect(computed, `"${text}": ${fg} on ${bg} computes to ${ratio(theme, fg, bg).toFixed(2)}:1`).toBe(figure);
  });
});
