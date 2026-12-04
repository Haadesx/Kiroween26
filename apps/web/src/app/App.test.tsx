// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { Trace } from '@tabquest/core';
import { App } from './App';

// These tests describe a known nine-step recording. In the app a golden trace wins over the
// hand-written sample, and CI replaces the sample with a real recording, so pin the tests to the
// sample instead of whatever is bundled: the UI behaviour is what is under test here.
vi.mock('../trace/loadTraces', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../trace/loadTraces')>();
  const sample = (await import('../../../../traces/sample/cursed.sample.trace.json')).default as Trace;
  return {
    ...actual,
    getTrace: (taskId: string) => (taskId === 'cursed-checkout' ? { trace: sample, source: 'sample' as const } : null),
  };
});

const STEP_TEXTS = [
  "Step 1: Tab → focus on 'Skip to cart' link",
  "Step 2: Tab → focus on 'Potions & Peril' link",
  "Step 3: Tab → focus on 'Remove Ghost Lantern' button",
  "Step 4: Tab → focus on 'Remove Spirit Board' button",
  "Step 5: Tab → focus on 'Checkout' button",
  "Step 6: Enter → focus on 'Email' textbox in dialog 'Join the Coven'",
  "Step 7: Tab → focus on 'Join' button in dialog 'Join the Coven'",
  "Step 8: Tab → focus on 'Email' textbox in dialog 'Join the Coven'",
  "Step 9: Escape → focus on 'Email' textbox in dialog 'Join the Coven'",
];

function traceItems(): HTMLElement[] {
  const list = screen.getByRole('list', { name: 'Steps' });
  return within(list).getAllByRole('listitem');
}

/**
 * The shell plays the cursed recording once on load unless the visitor asked for reduced motion.
 * Pinning reduce here keeps every other assertion in this file about a still page; the autoplay
 * itself is covered in autoplay.test.tsx, where the preference is stubbed the other way.
 */
beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
});

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.theme;
});

describe('trace list', () => {
  it('renders the sample trace as nine steps in the plain-text format', () => {
    render(<App />);

    expect(traceItems().map((item) => item.textContent)).toEqual(STEP_TEXTS);
  });

  it('marks the first step as the current step on load', () => {
    render(<App />);

    const items = traceItems();
    expect(items[0]?.getAttribute('aria-current')).toBe('step');
    expect(items[1]?.getAttribute('aria-current')).toBeNull();
  });
});

describe('replay controls', () => {
  it('moves aria-current and the live region with Step forward', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Step forward' }));

    const items = traceItems();
    expect(items[0]?.getAttribute('aria-current')).toBeNull();
    expect(items[1]?.getAttribute('aria-current')).toBe('step');
    expect(screen.getByTestId('live-region').textContent).toContain(
      "Step 2 of 9: Tab. Focus is on 'Potions & Peril', link.",
    );

    fireEvent.click(screen.getByRole('button', { name: 'Step back' }));

    expect(traceItems()[0]?.getAttribute('aria-current')).toBe('step');
  });

  it('steps with the Right and Left arrow keys, and plays with Space, while focus is not on a control', () => {
    render(<App />);

    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    expect(traceItems()[1]?.getAttribute('aria-current')).toBe('step');

    fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
    expect(traceItems()[0]?.getAttribute('aria-current')).toBe('step');

    fireEvent.keyDown(document.body, { key: ' ' });
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
  });

  it('leaves Space to the focused button instead of toggling the replay', () => {
    render(<App />);

    const toggle = screen.getByRole('button', { name: 'Play' });
    fireEvent.keyDown(toggle, { key: ' ' });

    // The global shortcut must not have fired: the button still reads Play, not Pause.
    expect(screen.getByRole('button', { name: 'Play' })).toBe(toggle);
  });

  it('switches to the fixed task from Show fix', () => {
    render(<App />);

    const showFix = screen.getByRole('button', { name: 'Show fix' }) as HTMLButtonElement;
    expect(showFix.disabled).toBe(false);

    fireEvent.click(showFix);

    expect(screen.getByLabelText('Task')).toHaveProperty('value', 'cursed-checkout-fixed');
    expect(screen.getByTestId('task-title').textContent).toBe('Cursed Checkout (fixed)');
    expect(screen.getByTestId('fix-panel')).toBeTruthy();
    // The fixed trace is Kiro's P2 output, so the pane says so instead of rendering an empty maze.
    expect(screen.getByText('No recording for this task yet.')).toBeTruthy();
    // Controls stay mounted and disable themselves: unmounting would strand the keyboard user.
    expect((screen.getByRole('button', { name: 'Step forward' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Play' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('findings', () => {
  it('counts the same problems in the steps line as the findings panel shows', () => {
    const { container } = render(<App />);
    const results = ['Task completed', 'Loop with a way out'];
    const kinds = [...results, 'Keyboard trap', 'Goal not reached', 'Keyboard lost'];
    const cards = screen
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent ?? '')
      .filter((text) => kinds.some((label) => text.startsWith(label)));
    const problems = cards.filter((text) => !results.some((label) => text.startsWith(label))).length;
    const outline = Number(/(\d+) controls? shows? no outline/.exec(container.textContent ?? '')?.[1] ?? 0);
    const expected = problems + outline;
    const line = container.querySelector('.trace-meta')?.textContent ?? '';
    if (expected === 0) expect(line.endsWith('no problems found')).toBe(true);
    else expect(line.endsWith(expected + (expected === 1 ? ' problem found' : ' problems found'))).toBe(true);
  });

  it('renders the Join the Coven trap as a heading with its explanation', () => {
    render(<App />);

    const heading = screen.getByRole('heading', { level: 3, name: "Keyboard trap in 'Join the Coven'" });
    expect(heading).toBeTruthy();
    expect(
      screen.getByText(
        'In the “Join the Coven” popup the keyboard goes round “Email” and “Join”, and no key gets it out.',
      ),
    ).toBeTruthy();
  });

  it('jumps the replay to the first step that reaches the finding', () => {
    render(<App />);

    const jump = screen.getByRole('link', { name: 'Jump to step 6' });
    fireEvent.click(jump);

    expect(traceItems()[5]?.getAttribute('aria-current')).toBe('step');
  });

  it('announces a finding in the live region when its step is reached', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('link', { name: 'Jump to step 6' }));

    const live = screen.getByTestId('live-region').textContent ?? '';
    expect(live).toContain('Finding (Keyboard trap):');
  });

  it('announces that finding once, not again on the next step that visits it', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('link', { name: 'Jump to step 6' }));
    fireEvent.click(screen.getByRole('button', { name: 'Step forward' }));

    const live = screen.getByTestId('live-region').textContent ?? '';
    expect(live).toContain('Step 7 of 9');
    expect(live).not.toContain('Finding (');
  });
});

describe('task picker', () => {
  it('switches tasks and says when one has no trace yet', () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText('Task'), { target: { value: 'haunted-settings' } });

    expect(screen.getByLabelText('Task')).toHaveProperty('value', 'haunted-settings');
    expect(screen.getByTestId('task-title').textContent).toBe('Haunted Settings');
    expect(screen.getByText('No recording for this task yet.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Step forward' }) as HTMLButtonElement).disabled).toBe(true);
    // The reading preference must not disappear with the replay controls.
    expect(screen.getByRole('button', { name: 'High contrast' })).toBeTruthy();
  });

  it('accepts the cursed checkout from the picker after switching away', () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText('Task'), { target: { value: 'haunted-settings' } });
    fireEvent.change(screen.getByLabelText('Task'), { target: { value: 'cursed-checkout' } });

    expect(traceItems()).toHaveLength(9);
  });
});

describe('high contrast', () => {
  it('flips aria-pressed and the data-theme attribute on the html element', () => {
    render(<App />);

    const toggle = screen.getByRole('button', { name: 'High contrast' });
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(document.documentElement.getAttribute('data-theme')).toBe('normal');

    fireEvent.click(toggle);

    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(document.documentElement.getAttribute('data-theme')).toBe('high-contrast');

    fireEvent.click(toggle);

    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(document.documentElement.getAttribute('data-theme')).toBe('normal');
  });
});

describe('export test', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('downloads the generated Playwright spec as a Blob with its header', async () => {
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:spec');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectURL,
    });
    const downloaded: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      downloaded.push(this.download);
    });

    render(<App />);

    const button = screen.getByRole('button', { name: 'Export test' }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    expect(screen.getByText(/repeats the keys recorded in the sample/)).toBeTruthy();

    // The live region is always mounted and empty until a download is asked for.
    expect(screen.getByTestId('export-status').textContent).toBe('');
    fireEvent.click(button);
    expect(screen.getByTestId('export-status').textContent).toBe('Download requested: cursed-checkout.spec.ts');
    expect(screen.getByTestId('export-status').getAttribute('role')).toBe('status');
    expect(downloaded).toEqual(['cursed-checkout.spec.ts']);
    const blob = createObjectURL.mock.calls[0]?.[0];
    expect(blob).toBeInstanceOf(Blob);
    expect(blob?.type).toContain('typescript');
    const spec = (await blob?.text()) ?? '';
    expect(spec).toContain("import { expect, test } from '@playwright/test';");
    expect(spec).toContain("// Generated by `tabquest codegen` from the 'cursed-checkout' trace");
    expect(spec).toContain('test("trap: dialog \'Join the Coven\' can be left with Escape"');
  });

  it('disables Export test with an explanation when the task has no trace', () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText('Task'), { target: { value: 'haunted-settings' } });

    const button = screen.getByRole('button', { name: 'Export test' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.getByText(/so there is no test to download/)).toBeTruthy();
  });
});

describe('provenance', () => {
  it('says where the recording under the maze came from', () => {
    render(<App />);

    const line = screen.getByTestId('provenance').textContent ?? '';
    expect(line).toContain('2 Dec 2026');
    expect(line).toMatch(/hand-written sample|real browser/);
  });

  // Feature: bounds-line, Requirement 1.1 and 2.1: How it works promises the budgets are printed with each trace.
  it('prints the bounds of the trace it shows, right after the provenance line', async () => {
    render(<App />);
    const { boundsLine } = await import('../trace/provenance');
    const sample = (await import('../../../../traces/sample/cursed.sample.trace.json')).default as Trace;
    const bounds = screen.getByTestId('bounds');
    expect(bounds.textContent).toBe(boundsLine(sample));
    expect(screen.getByTestId('provenance').nextElementSibling).toBe(bounds);
  });
});

describe('judges tour', () => {
  it('renders a disclosure with four steps and links to the repo and the fixtures', () => {
    render(<App />);

    const tour = screen.getByTestId('judges-tour');
    expect(tour.tagName).toBe('DETAILS');

    const summary = within(tour).getByText('For judges: 60-second tour');
    expect(summary.tagName).toBe('SUMMARY');
    expect(within(tour).getAllByRole('listitem')).toHaveLength(4);
    expect(within(tour).getByRole('link', { name: 'Source on GitHub' }).getAttribute('href')).toBe(
      'https://github.com/Haadesx/Kiroween26',
    );
    expect(within(tour).getByRole('link', { name: 'Test pages' }).getAttribute('href')).toBe('/fixtures/');
  });
});

describe('show fix announcement', () => {
  it('announces the switch in the live region and clears the notice on the next action', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Show fix' }));

    expect(screen.getByTestId('live-region').textContent).toContain(
      'Showing the fixed version: Cursed Checkout (fixed).',
    );

    fireEvent.change(screen.getByLabelText('Task'), { target: { value: 'cursed-checkout' } });

    expect(screen.getByTestId('live-region').textContent).toContain('Step 1 of 9');
    expect(screen.getByTestId('live-region').textContent).not.toContain('Showing the fixed version');
  });
});

describe('escape from a task with no recording', () => {
  it('offers a real button back to a recorded task instead of leaving only the select', () => {
    render(<App />);

    expect(screen.queryByTestId('back-to-recorded-task')).toBeNull();

    fireEvent.change(screen.getByLabelText('Task'), { target: { value: 'haunted-settings' } });

    const back = screen.getByRole('button', { name: 'Back to Cursed Checkout' });
    fireEvent.click(back);

    expect(screen.getByLabelText('Task')).toHaveProperty('value', 'cursed-checkout');
    expect(screen.queryByTestId('back-to-recorded-task')).toBeNull();
    expect(screen.getByTestId('live-region').textContent).toContain('Showing Cursed Checkout.');
  });

  it('offers the same way back after Show fix when the fixed trace is not bundled', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Show fix' }));

    expect(screen.getByLabelText('Task')).toHaveProperty('value', 'cursed-checkout-fixed');
    expect(screen.getByTestId('back-to-recorded-task')).toBeTruthy();
  });
});

describe('focus survives a control that removes itself', () => {
  it('moves focus to the task picker when the way back disappears', () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText('Task'), { target: { value: 'haunted-settings' } });

    const back = screen.getByRole('button', { name: 'Back to Cursed Checkout' });
    back.focus();
    fireEvent.click(back);

    expect(document.activeElement).toBe(screen.getByLabelText('Task'));
    expect(screen.queryByTestId('back-to-recorded-task')).toBeNull();
  });

  it('moves focus off Show fix before it turns disabled', () => {
    render(<App />);

    const showFix = screen.getByRole('button', { name: 'Show fix' });
    showFix.focus();
    fireEvent.click(showFix);

    const picker = screen.getByLabelText('Task');
    expect(picker).toHaveProperty('value', 'cursed-checkout-fixed');
    expect(document.activeElement).toBe(picker);
  });
});

describe('download status is scoped to its task', () => {
  it("does not show one task's download while another task is selected", () => {
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:spec');
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: createObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Export test' }));
    expect(screen.getByTestId('export-status').textContent).toContain('Download requested: cursed-checkout.spec.ts');

    fireEvent.change(screen.getByLabelText('Task'), { target: { value: 'haunted-settings' } });
    expect(screen.getByTestId('export-status').textContent).toBe('');
    expect(screen.getByTestId('export-status').isConnected).toBe(true);

    vi.restoreAllMocks();
  });
});
