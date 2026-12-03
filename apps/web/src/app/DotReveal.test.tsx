// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { DotReveal } from './DotReveal';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('DotReveal', () => {
  it('stops and hands over once when reduced motion turns on mid-reveal', () => {
    // jsdom has no 2D canvas or font loading; stand in just enough for the reveal to stay in 'run'.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as CanvasRenderingContext2D);
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { load: () => new Promise(() => undefined) },
    });
    const onDone = vi.fn();

    const { rerender } = render(<DotReveal reducedMotion={false} onDone={onDone} />);
    expect(screen.getByTestId('dot-reveal').dataset.phase).toBe('run');
    expect(onDone).not.toHaveBeenCalled();

    rerender(<DotReveal reducedMotion onDone={onDone} />);
    expect(screen.queryByTestId('dot-reveal')).toBeNull();
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
