// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CaseStory, storyFacts } from './CaseStory';
import * as traces from '../trace/loadTraces';
import { getTrace } from '../trace/loadTraces';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const trace = (id: 'cursed-checkout' | 'cursed-checkout-fixed' | 'haunted-settings') => getTrace(id)?.trace ?? null;

describe('CaseStory', () => {
  it('reads every number it states from the bundled recordings', () => {
    const facts = storyFacts(trace('cursed-checkout'), trace('cursed-checkout-fixed'), trace('haunted-settings'));
    expect(facts.trapContainer).toBe('Join the Coven');
    expect(facts.trapKeys).toBe(2);
    expect(facts.reachable).toBe(Object.keys(trace('cursed-checkout')!.nodes).length);
    expect(facts.invisibleName).toMatch(/Gift-wrap/);
    expect(facts.fixedInvisible).toBe(0);
    expect(facts.loopContainer).toBe('Choose your familiar');
    expect(facts.fixedKeys).toEqual(['Shift+Tab', 'Enter', 'Escape', 'Tab', 'Tab', 'Tab', 'Enter']);
  });

  it('claims nothing it cannot read when a recording is missing', () => {
    const facts = storyFacts(null, null, null);
    expect(Object.values(facts).every((value) => value === null)).toBe(true);
  });

  it('tells the story in order, as text, with the live tool after it', () => {
    render(<CaseStory repoUrl="https://example.test/repo" />);
    const headings = screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);
    expect(headings).toEqual([
      'A shop that works fine with a mouse',
      'The automated scan passes it',
      "A keyboard user can't buy anything",
      'What TabQuest does',
      'What it found in this shop',
      'The fix, proven',
      'Not just our test shop',
    ]);
    expect(screen.getByText(/After 2 keys they are stuck for good/)).toBeTruthy();
    expect(screen.getByText(/7 keys: Shift\+Tab, Enter, Escape, Tab, Tab, Tab, Enter/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Now replay the cursed run yourself' }).getAttribute('href')).toBe(
      '#replay-heading',
    );
  });

  it('says nothing about a run that is not bundled', () => {
    vi.spyOn(traces, 'getTrace').mockReturnValue(null);
    const { container } = render(<CaseStory repoUrl="https://example.test/repo" />);
    expect(container.textContent).toBe('');
  });

  it('scopes its claims to the tested keys and to what codegen exports', () => {
    render(<CaseStory repoUrl="https://example.test/repo" />);
    const text = document.body.textContent ?? '';
    expect(text).not.toMatch(/every way out|all \d+ places|marks it safe|Each finding also exports/);
    expect(text).toMatch(/from none of them do the five keys lead there/);
    expect(text).toMatch(/intentional loop with a tested exit/);
    expect(text).toMatch(/The trap also exports as a Playwright regression test/);
    // Only the two editors were run through TabQuest; the public statement is reported, not reproduced.
    expect(text).not.toMatch(/Each case below was rebuilt/);
    expect(text).toMatch(/We loaded four libraries exactly as published/);
    expect(text).toMatch(/We have not reproduced this one/);
  });

  it('offers a replay of each real library only when the tool can load it', () => {
    const onReplay = vi.fn();
    render(<CaseStory repoUrl="https://example.test/repo" onReplay={onReplay} />);
    fireEvent.click(screen.getByRole('button', { name: 'Replay Monaco in TabQuest' }));
    fireEvent.click(screen.getByRole('button', { name: 'Replay tingle.js in TabQuest' }));
    expect(onReplay.mock.calls).toEqual([['monaco-tab-trapping'], ['tingle-modal-focus-lost']]);
    cleanup();
    render(<CaseStory repoUrl="https://example.test/repo" />);
    expect(screen.queryByRole('button', { name: /Replay .* in TabQuest/ })).toBeNull();
  });
});
