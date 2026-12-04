// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { JudgeHeadline } from './JudgeHeadline';

afterEach(cleanup);

const CURSED = { canOrder: false, keys: 2, kind: 'trap' } as const;
const FIXED = { canOrder: true, keys: 7, kind: 'completed' } as const;

describe('JudgeHeadline', () => {
  it('states the verdict and the keys it takes to get stuck', () => {
    render(<JudgeHeadline cursed={CURSED} fixed={FIXED} showingFixed={false} automatedOn="checkout" />);

    const text = screen.getByTestId('judge-headline').textContent ?? '';
    expect(text).toContain('An automated accessibility checker finds no serious problems on this checkout.');
    expect(text).toContain("A keyboard user still can't place an order: they are stuck after 2 key presses.");
    expect(text).not.toMatch(/[✓✗]/);
    expect(screen.queryByTestId('judge-headline-fixed')).toBeNull();
  });

  it('adds the completed line next to the stuck one on the fixed task', () => {
    render(<JudgeHeadline cursed={CURSED} fixed={FIXED} showingFixed automatedOn="checkout" />);

    const text = screen.getByTestId('judge-headline').textContent ?? '';
    expect(text).toContain('stuck after 2 key presses');
    expect(screen.getByTestId('judge-headline-fixed').textContent).toBe(
      'With the fix, the same task finishes in 7 key presses.',
    );
  });

  it('names another page rather than the checkout when the shop is not the task', () => {
    render(<JudgeHeadline cursed={CURSED} fixed={null} showingFixed={false} automatedOn="page" />);

    expect(screen.getByTestId('judge-headline').textContent).toContain('no serious problems on this page.');
  });

  it('prints no automated-check claim for a page no automated check covers', () => {
    render(<JudgeHeadline cursed={CURSED} fixed={null} showingFixed={false} automatedOn={null} />);

    const text = screen.getByTestId('judge-headline').textContent ?? '';
    expect(text).not.toContain('automated accessibility checker');
    expect(text).toContain("A keyboard user still can't place an order");
  });

  it('never invents a verdict for a trace with no conclusive finding', () => {
    render(
      <JudgeHeadline
        cursed={{ canOrder: false, keys: null, kind: null }}
        fixed={null}
        showingFixed={false}
        automatedOn="checkout"
      />,
    );

    const text = screen.getByTestId('judge-headline').textContent ?? '';
    expect(text).toContain('No recorded result for this task yet');
    expect(text).not.toContain("can't place an order");
    expect(text).not.toMatch(/stuck after/);
  });

  it('says the order completes, without the stuck clause, when the cursed trace completes', () => {
    render(
      <JudgeHeadline
        cursed={{ canOrder: true, keys: 4, kind: 'completed' }}
        fixed={FIXED}
        showingFixed={false}
        automatedOn="checkout"
      />,
    );

    const text = screen.getByTestId('judge-headline').textContent ?? '';
    expect(text).toContain('A keyboard user can place an order: it takes 4 key presses.');
    expect(text).not.toContain('stuck after');
    expect(text).not.toContain("can't place an order");
  });

  it('quotes no keys for a blocked goal, because there is no replay to count', () => {
    render(
      <JudgeHeadline
        cursed={{ canOrder: false, keys: null, kind: 'blocked' }}
        fixed={null}
        showingFixed={false}
        automatedOn="checkout"
      />,
    );

    const text = screen.getByTestId('judge-headline').textContent ?? '';
    expect(text).toContain("A keyboard user still can't place an order.");
    expect(text).not.toMatch(/stuck after/);
  });
});
