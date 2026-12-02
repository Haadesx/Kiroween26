// Findings → @playwright/test regression tests (G-21, wp5-cli).
//
// The generated tests assert the DESIRED behaviour, not the bug: a `trap` finding becomes a
// test that leaves the dialog and checks focus came back out, so the spec is red on the cursed
// fixture and green once the page is fixed (AT5). Generation is pure — same trace in, same
// bytes out: no timestamps, no Map iteration order, no clock.
import type { Finding, Key, Predicate, TaskSpec, Trace } from '@tabquest/core';

/** Must match the CLI and the tasks' repo-relative startUrl rule. */
const DEFAULT_BASE_URL = 'http://localhost:4173/';

/** Helpers are emitted only when a test needs them, in this fixed order. */
const HELPER_ORDER = ['replayKeys', 'byRole', 'focusInside', 'tabToControl', 'isFocused'] as const;

type HelperName = (typeof HELPER_ORDER)[number];

const HELPERS: Record<HelperName, string> = {
  replayKeys: `/** Replay traced keys. Playwright names the space bar ' '. */
async function replayKeys(page: Page, keys: string[]): Promise<void> {
  for (const key of keys) {
    await page.keyboard.press(key === 'Space' ? ' ' : key);
  }
}`,
  byRole: `/** Role + accessible name lookup, using the role names the trace records. */
function byRole(page: Page, role: string, name: string): Locator {
  return page.getByRole(role as Parameters<Page['getByRole']>[0], { name, exact: true });
}`,
  focusInside: `/**
 * True while focus sits inside THIS dialog. Scoped on purpose: when a nested dialog closes it
 * correctly returns focus to a control inside its parent dialog, and a page-wide check would
 * call that a failure.
 */
async function focusInside(dialog: Locator): Promise<boolean> {
  return (
    (await dialog.count()) > 0 &&
    dialog.evaluate((el) => el.getClientRects().length > 0 && el.contains(document.activeElement))
  );
}`,
  tabToControl: `/** Tab until the named control has focus — no mouse, no fixed sleeps. */
async function tabToControl(page: Page, role: string, name: string, maxPresses: number): Promise<void> {
  const control = byRole(page, role, name);
  for (let press = 0; press < maxPresses; press += 1) {
    if ((await control.count()) > 0 && (await control.evaluate((el) => el === document.activeElement))) {
      return;
    }
    await page.keyboard.press('Tab');
  }
  throw new Error(\`Focus never reached the \${role} "\${name}" after \${maxPresses} Tab presses.\`);
}`,
  isFocused: `/** Immediate focus check, for composing \`any\` goals. */
async function isFocused(page: Page, role: string, name: string): Promise<boolean> {
  const control = byRole(page, role, name);
  return (await control.count()) > 0 && control.evaluate((el) => el === document.activeElement);
}`,
};

/** Tab presses the close-control test may spend looking for the control. */
const CLOSE_CONTROL_TAB_LIMIT = 12;

const js = (value: unknown): string => JSON.stringify(value);

/** Single-quoted string literal when that is unambiguous (keeps the generated file readable). */
const quote = (value: string): string => (/^[^'\\\n\r]*$/.test(value) ? `'${value}'` : js(value));

/** `['Tab', 'Enter']` */
const keysLiteral = (keys: readonly Key[]): string => `[${keys.map(quote).join(', ')}]`;

/** `<task-id>.spec.ts`, with path separators flattened so a trace can never escape the out dir. */
export function specFileName(taskId: string): string {
  return `${taskId.replace(/[^\w.-]+/g, '-')}.spec.ts`;
}

/**
 * A trap finding a dialog regression test can describe. Traps without a container are top-level
 * focus cycles: there is no dialog to assert on, so they are reported in the file as a comment
 * instead of becoming a test that could only fail on its own precondition.
 */
function isContainerTrap(finding: Finding): finding is Finding & { container: string } {
  return finding.kind === 'trap' && finding.container !== null;
}

/**
 * A control inside the trapped container that closes it. The cursed fixture's close "×" is a
 * `<div>`, so it never shows up here and no close-control test is generated for that page.
 */
function findCloseControl(
  finding: Finding & { container: string },
  trace: Trace,
): { role: string; name: string } | null {
  for (const nodeId of finding.nodes) {
    const node = trace.nodes[nodeId];
    if (node === undefined) continue;
    const { focus } = node;
    if (focus.inDialog !== finding.container || focus.isBody) continue;
    if ((focus.role === 'button' || focus.role === 'link') && /^(close|dismiss|cancel)\b/i.test(focus.name)) {
      return { role: focus.role, name: focus.name };
    }
  }
  return null;
}

interface Entry {
  /** Selector of the page-level control that has focus just before the dialog opens. */
  opener: string;
  /** Keys replayed before that control is activated. */
  before: Key[];
  /** The activating key and every key after it: the tail is never shortened. */
  after: Key[];
}

/**
 * Where the finding's own replay enters the trapped dialog, and which control opened it.
 *
 * The trace is walked from a fresh-page focus (`<body>`) along `finding.replay`, so the opener is the
 * control *this* trace used — not the lowest-numbered edge into the container, which picks the wrong
 * button when two controls open the same dialog.
 *
 * Only the prefix is separated; `after` is the activating key **and everything that follows it**, so a
 * trap that is only reached by pressing more keys inside the dialog is still reproduced. That is the
 * whole point of asserting the opener: the split is an observation, not a shortcut.
 *
 * Returns null when no walk follows the whole replay and lands inside the trapped ring (the replay and
 * the edges disagree), and then the test replays the whole sequence and does not claim focus restoration.
 */
function replayEntry(finding: Finding & { container: string }, trace: Trace): Entry | null {
  const container = finding.container;
  const nodeIds = Object.keys(trace.nodes);
  const trapped = new Set(finding.nodes);
  const inContainer = (id: string): boolean => trace.nodes[id]?.focus.inDialog === container;
  // "Outside" means a different dialog context, so a nested dialog's opener can itself be a control
  // inside another dialog. Requiring a page-level focus would make an inside control look like the
  // opener of a nested dialog.
  const outside = (id: string): boolean => trace.nodes[id]?.focus.inDialog !== container;
  // A replay always begins on a fresh page, so it always starts on <body>. Any other start would
  // produce a prefix that does not replay from where the generated test actually begins.
  // The initial macro is the one the recorded steps begin in: several body vertices can exist (one per
  // macro that was reset to <body>), and using the wrong one yields a prefix that does not replay.
  const firstStep = trace.steps[0];
  const startMacro = firstStep === undefined ? undefined : trace.nodes[firstStep.node]?.macro;
  const bodyStarts = nodeIds.filter((id) => {
    const node = trace.nodes[id];
    return node?.focus.isBody === true && (startMacro === undefined || node.macro === startMacro);
  });
  for (const start of bodyStarts) {
    let current = start;
    let entry: Entry | null = null;
    let walkable = true;
    for (let index = 0; index < finding.replay.length; index += 1) {
      const key = finding.replay[index]!;
      const edge = trace.edges.find((candidate) => candidate.from === current && candidate.key === key);
      if (edge === undefined) {
        // A partial walk vouches for nothing: a prefix it produced would not replay from a fresh page.
        walkable = false;
        break;
      }
      const focus = trace.nodes[current]?.focus;
      // The opener is the control whose activation moves focus into this dialog from another context.
      if (entry === null && focus !== undefined && !focus.isBody && outside(current) && inContainer(edge.to)) {
        entry = { opener: focus.selector, before: finding.replay.slice(0, index), after: finding.replay.slice(index) };
      }
      current = edge.to;
    }
    // Only trust the derivation when the whole replay, tail included, ends inside the trapped ring.
    if (walkable && entry !== null && trapped.has(current)) return entry;
  }
  return null;
}

/** The shortest completed replay, or null when the goal was never reached. */
function completedReplay(trace: Trace): Key[] | null {
  let best: Key[] | null = null;
  for (const finding of trace.findings) {
    if (finding.kind !== 'completed') continue;
    if (best === null || finding.replay.length < best.length) best = [...finding.replay];
  }
  return best;
}

/** Human-readable form of a predicate, for test names. */
function predicateLabel(predicate: Predicate): string {
  switch (predicate.type) {
    case 'textVisible':
      return `text ${quote(predicate.text)} is visible`;
    case 'urlMatches':
      return `URL matches /${predicate.pattern}/`;
    case 'focused':
      return `${predicate.role} ${quote(predicate.name)} is focused`;
    case 'all':
      return predicate.of.map(predicateLabel).join(' and ');
    case 'any':
      return predicate.of.map(predicateLabel).join(' or ');
  }
}

/**
 * Boolean expression that is true when the predicate holds right now. Native matchers carry the
 * nice failure messages, so this is only used to compose `any` (where there is no single matcher).
 */
function immediateExpression(predicate: Predicate, helpers: Set<HelperName>): string {
  switch (predicate.type) {
    case 'textVisible':
      return `await page.getByText(${quote(predicate.text)}).isVisible()`;
    case 'urlMatches':
      return `new RegExp(${quote(predicate.pattern)}).test(page.url())`;
    case 'focused':
      helpers.add('byRole');
      helpers.add('isFocused');
      return `await isFocused(page, ${quote(predicate.role)}, ${quote(predicate.name)})`;
    case 'all':
      return predicate.of.length === 0
        ? 'true'
        : `(${predicate.of.map((p) => immediateExpression(p, helpers)).join(') && (')})`;
    case 'any':
      return predicate.of.length === 0
        ? 'false'
        : `(${predicate.of.map((p) => immediateExpression(p, helpers)).join(') || (')})`;
  }
}

/** Assertion lines for the goal predicate: native matchers, composed for `all`/`any`. */
function assertionLines(predicate: Predicate, helpers: Set<HelperName>, indent: string): string[] {
  switch (predicate.type) {
    case 'textVisible':
      return [`${indent}await expect(page.getByText(${quote(predicate.text)})).toBeVisible();`];
    case 'urlMatches':
      return [`${indent}await expect(page).toHaveURL(new RegExp(${quote(predicate.pattern)}));`];
    case 'focused':
      helpers.add('byRole');
      return [`${indent}await expect(byRole(page, ${quote(predicate.role)}, ${quote(predicate.name)})).toBeFocused();`];
    case 'all':
      return predicate.of.flatMap((child) => assertionLines(child, helpers, indent));
    case 'any':
      return [
        `${indent}await expect`,
        `${indent}  .poll(async () => {`,
        `${indent}    return ${immediateExpression(predicate, helpers)};`,
        `${indent}  })`,
        `${indent}  .toBe(true);`,
      ];
  }
}

interface GeneratedTest {
  title: string;
  body: string[];
  /**
   * Playwright skip reason. Only the placeholder uses it: a generated file that cannot test anything
   * must report "skipped", because a passing no-op would claim the page was checked.
   */
  skipped?: string;
}

/** A block that is only a comment: used when a trace cannot justify a goal test. */
interface CommentBlock {
  comment: string[];
}

type Block = GeneratedTest | CommentBlock;

const isComment = (block: Block): block is CommentBlock => 'comment' in block;

function indentLines(lines: string[], indent: string): string[] {
  return lines.map((line) => (line.length === 0 ? line : `${indent}${line}`));
}

function renderBlock(block: Block): string {
  if (isComment(block)) return block.comment.map((line) => `// ${line}`).join('\n');
  // Only ask for the page fixture in tests that touch it, so the placeholder has no unused argument.
  const params = block.body.some((line) => /\bpage\b/.test(line)) ? 'async ({ page })' : 'async ()';
  const call = block.skipped === undefined ? `test(${js(block.title)}` : `test.skip(${js(block.title)}`;
  const reason = block.skipped === undefined ? [] : [`// skipped: ${block.skipped}`];
  return [...reason, `${call}, ${params} => {`, ...indentLines(block.body, '  '), '});'].join('\n');
}

/** The trap test: replay the finding's keys, then require a keyboard exit that un-focuses the dialog. */
function trapTests(finding: Finding & { container: string }, trace: Trace, helpers: Set<HelperName>): GeneratedTest[] {
  const container = finding.container;
  const dialog = `page.getByRole('dialog', { name: ${quote(container)} })`;
  helpers.add('replayKeys');
  helpers.add('focusInside');

  const entry = replayEntry(finding, trace);
  const dialogLocator = `const dialog = ${dialog};`;
  const open = [
    `await page.goto(TASK_URL);`,
    ...(entry === null ? [] : [`await replayKeys(page, ${keysLiteral(entry.before)});`]),
    // The docs promise the dialog returns focus to its opener; asserting it *before* the activating
    // key also proves the test is standing on the control this trace actually used.
    ...(entry === null ? [] : [`await expect(page.locator(${quote(entry.opener)})).toBeFocused();`]),
    `await replayKeys(page, ${keysLiteral(entry === null ? finding.replay : entry.after)});`,
    dialogLocator,
    // The test is only meaningful if the replay actually opened the dialog. Without this the whole
    // test passes on a page whose opener does nothing: `toBeHidden()` is true for a locator that
    // never matched anything, so a broken page would satisfy the desired outcome by never showing
    // the dialog at all. Asserting the premise turns that into a failure.
    'await expect(dialog).toBeVisible();',
    // The premise of the trap, observed rather than assumed: a fixed page may no longer leave this
    // path inside the dialog, and then there is no trap to leave.
    // Both the premise and the postcondition are scoped to THIS dialog: a fixed nested dialog
    // returns focus to its parent dialog, which a page-wide check would misread as a failure.
    'const trapped = await focusInside(dialog);',
  ];
  const left = [`await expect(dialog).toBeHidden();`, `await expect.poll(() => focusInside(dialog)).toBe(false);`];
  const restoreFocus = entry === null ? [] : [`await expect(page.locator(${quote(entry.opener)})).toBeFocused();`];

  const tests: GeneratedTest[] = [
    {
      title: `trap: dialog ${quote(container)} can be left with Escape`,
      body: [
        ...open,
        `await page.keyboard.press('Escape');`,
        ...left,
        `if (trapped) {`,
        ...indentLines(restoreFocus, '  '),
        '}',
      ],
    },
  ];

  const closeControl = findCloseControl(finding, trace);
  if (closeControl !== null) {
    helpers.add('tabToControl');
    tests.push({
      title: `trap: dialog ${quote(container)} can be left with its close control`,
      body: [
        ...open,
        `if (!trapped) return; // this page no longer enters the dialog on this path: nothing to leave`,
        `await tabToControl(page, ${quote(closeControl.role)}, ${quote(closeControl.name)}, ${CLOSE_CONTROL_TAB_LIMIT});`,
        `await page.keyboard.press('Enter');`,
        ...left,
        ...restoreFocus,
      ],
    });
  }
  return tests;
}

/**
 * The goal test: replay the recorded keyboard path and assert the goal predicate.
 *
 * Only a `completed` finding justifies one. Without it there is no path to replay, so a goal test
 * would either fail on every page (noise) or be marked `test.fail` (a false green on the broken page),
 * so nothing is emitted except a comment pointing at the fixed trace. The trap test already carries
 * the fail-on-cursed / pass-on-fixed polarity (decision: claude-orch, 2026-12-02).
 */
function goalTest(task: TaskSpec, replay: Key[] | null, helpers: Set<HelperName>): GeneratedTest | CommentBlock {
  if (replay === null) {
    return {
      comment: [
        `goal: ${predicateLabel(task.goal)} — not exported`,
        'no keyboard path to the goal was recorded; regenerate from the fixed trace',
        'a `completed` finding turns this into a goal test.',
      ],
    };
  }
  helpers.add('replayKeys');
  const lines = [
    `await page.goto(TASK_URL);`,
    ...(replay.length > 0 ? [`await replayKeys(page, ${keysLiteral(replay)});`] : []),
    ...assertionLines(task.goal, helpers, ''),
  ];
  return { title: `goal: ${predicateLabel(task.goal)}`, body: lines };
}

/** Two traps in the same dialog would otherwise produce identical titles. */
function uniqueTitles(blocks: Block[]): Block[] {
  const seen = new Map<string, number>();
  return blocks.map((block) => {
    if (isComment(block)) return block;
    const count = seen.get(block.title) ?? 0;
    seen.set(block.title, count + 1);
    return count === 0 ? block : { ...block, title: `${block.title} (${count + 1})` };
  });
}

/** Generate the full `@playwright/test` file for one trace. Pure and byte-stable. */
export function generateSpec(trace: Trace): string {
  const helpers = new Set<HelperName>();
  const blocks: Block[] = [];

  for (const finding of trace.findings.filter(isContainerTrap)) {
    blocks.push(...trapTests(finding, trace, helpers));
  }
  const containerless = trace.findings.filter((finding) => finding.kind === 'trap' && finding.container === null);
  if (containerless.length > 0) {
    blocks.push({
      comment: containerless.map(
        (finding) => `trap with no dialog container, not exported: ${finding.explanation.replace(/\s+/g, ' ')}`,
      ),
    });
  }

  const replay = completedReplay(trace);
  blocks.push(goalTest(trace.task, replay, helpers));

  // A trace with only blocked/focus-lost findings has nothing to assert. Say so in the file:
  // an empty spec makes Playwright exit 1 with "No tests found", which reads like a generator bug.
  let placeholder = false;
  if (!blocks.some((block) => !isComment(block))) {
    placeholder = true;
    blocks.push({
      title: 'no testable finding in this trace',
      body: ['// The trace reported no trap and no completed goal, so there is nothing to assert yet.'],
      skipped: 'no trap or completed goal in the trace: nothing can be executed against this page yet',
    });
  }

  const orderedBlocks = uniqueTitles(blocks);
  const helperBlock = HELPER_ORDER.filter((name) => helpers.has(name)).map((name) => HELPERS[name]);
  const typeImports: string[] = [];
  const usesPage = (['replayKeys', 'byRole', 'tabToControl', 'isFocused'] as const).some((name) => helpers.has(name));
  if (usesPage) typeImports.push('Page');
  if (helpers.has('byRole') || helpers.has('focusInside')) typeImports.push('Locator');

  const header = [
    `// Generated by \`tabquest codegen\` from the ${quote(trace.task.id)} trace — do not edit by hand.`,
    '// Every test asserts the DESIRED behaviour: red on a page with the reported problem,',
    '// green once the page is fixed. TABQUEST_BASE_URL points the default URL at another base',
    '// path; TABQUEST_TASK_URL overrides it outright, e.g. ".../cursed-checkout/?fixed=1".',
    ...(placeholder
      ? [
          '// NOTE: this trace had nothing testable, so the only test below is SKIPPED. It proves',
          '// nothing about the page until a trap or a completed goal is recorded.',
        ]
      : []),
    '/// <reference lib="dom" />',
    `import { expect, test } from '@playwright/test';`,
    ...(typeImports.length > 0 ? [`import type { ${typeImports.join(', ')} } from '@playwright/test';`] : []),
  ];

  const taskUrl = [
    `const TASK_URL =`,
    `  process.env.TABQUEST_TASK_URL ??`,
    `  new URL(`,
    `    ${quote(trace.task.startUrl.replace(/^\//, ''))},`,
    `    (process.env.TABQUEST_BASE_URL ?? ${quote(DEFAULT_BASE_URL)}).replace(/\\/?$/, '/'),`,
    `  ).toString();`,
  ];

  const output = [header.join('\n'), taskUrl.join('\n'), ...helperBlock, ...orderedBlocks.map(renderBlock)];
  return `${output.join('\n\n')}\n`;
}
