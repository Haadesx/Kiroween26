// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { JudgeHeadline } from './JudgeHeadline';

afterEach(cleanup);

const CURSED = { canOrder: false, keys: 2, kind: 'trap' } as const;
const FIXED = { canOrder: true, keys: 7, kind: 'completed' } as const;

describe('JudgeHeadline', () => {
  it('states the verdict and the keys it takes to get stuck', () => {
    render(<JudgeHeadline cursed={CURSED} fixed={FIXED} showingFixed={false} />);

    const text = screen.getByTestId('judge-headline').textContent ?? '';
    expect(text).toContain('0 serious/critical WCAG A/AA violations');
    expect(text).toContain("Keyboard user ✗ can't place an order");
    expect(text).toContain('stuck after 2 keys');
    expect(screen.queryByTestId('judge-headline-fixed')).toBeNull();
  });

  it('adds the green completed line next to the stuck one on the fixed task', () => {
    render(<JudgeHeadline cursed={CURSED} fixed={FIXED} showingFixed />);

    const text = screen.getByTestId('judge-headline').textContent ?? '';
    expect(text).toContain('stuck after 2 keys');
    expect(screen.getByTestId('judge-headline-fixed').textContent).toContain('Task completed in 7 keys');
  });

  it('starts the fixed stamp with its check mark, never a stray separator dot (G-74)', () => {
    render(<JudgeHeadline cursed={CURSED} fixed={FIXED} showingFixed />);

    expect(screen.getByTestId('judge-headline-fixed').textContent).toBe('✓ Fixed: Task completed in 7 keys');
    // Read aloud or copied, the line still separates the two verdicts.
    expect(screen.getByTestId('judge-headline').textContent).toContain('stuck after 2 keys · ✓ Fixed:');
  });

  it('never invents a verdict for a trace with no conclusive finding', () => {
    render(<JudgeHeadline cursed={{ canOrder: false, keys: null, kind: null }} fixed={null} showingFixed={false} />);

    const text = screen.getByTestId('judge-headline').textContent ?? '';
    expect(text).toContain('no recorded outcome');
    expect(text).not.toContain("can't place an order");
    expect(text).not.toMatch(/stuck after/);
  });

  it('says the order completes, without the stuck clause, when the cursed trace completes', () => {
    render(
      <JudgeHeadline cursed={{ canOrder: true, keys: 4, kind: 'completed' }} fixed={FIXED} showingFixed={false} />,
    );

    const text = screen.getByTestId('judge-headline').textContent ?? '';
    expect(text).toContain('Keyboard user ✓ the order completes in 4 keys');
    expect(text).not.toContain('stuck after');
    expect(text).not.toContain("can't place an order");
  });

  it('quotes no keys for a blocked goal, because there is no replay to count', () => {
    render(
      <JudgeHeadline cursed={{ canOrder: false, keys: null, kind: 'blocked' }} fixed={null} showingFixed={false} />,
    );

    const text = screen.getByTestId('judge-headline').textContent ?? '';
    expect(text).toContain("Keyboard user ✗ can't place an order");
    expect(text).not.toMatch(/stuck after/);
  });
});
