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

  it('never invents numbers for a task it cannot read', () => {
    render(<JudgeHeadline cursed={{ canOrder: false, keys: null, kind: null }} fixed={null} showingFixed={false} />);

    const text = screen.getByTestId('judge-headline').textContent ?? '';
    expect(text).toContain("can't place an order");
    expect(text).not.toMatch(/stuck after/);
  });
});
