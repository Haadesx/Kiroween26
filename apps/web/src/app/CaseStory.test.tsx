// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { CaseStory, storyFacts } from './CaseStory';
import { getTrace } from '../trace/loadTraces';

afterEach(cleanup);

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
    render(<CaseStory />);
    const headings = screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);
    expect(headings).toEqual([
      'A shop that works fine with a mouse',
      'The automated scan passes it',
      "A keyboard user can't buy anything",
      'What TabQuest does',
      'What it found in this shop',
      'The fix, proven',
    ]);
    expect(screen.getByText(/After 2 keys they are stuck for good/)).toBeTruthy();
    expect(screen.getByText(/7 keys: Shift\+Tab, Enter, Escape, Tab, Tab, Tab, Enter/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Now replay the cursed run yourself' }).getAttribute('href')).toBe(
      '#replay-heading',
    );
  });
});
