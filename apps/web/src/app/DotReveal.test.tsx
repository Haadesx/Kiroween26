// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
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

  it('hands over when the display font fails to load', async () => {
    // A failed font request rejects (it does not just hang); the reveal must still end.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValueOnce({} as CanvasRenderingContext2D)
      .mockReturnValue(null);
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { load: () => Promise.reject(new Error('network')) },
    });
    const onDone = vi.fn();
    render(<DotReveal reducedMotion={false} onDone={onDone} />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 400));
    });
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('dot-reveal').dataset.phase).toBe('leave');
  });

  it('swallows only the click that dismissed the reveal', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as CanvasRenderingContext2D);
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { load: () => new Promise(() => undefined) },
    });
    const underneath = vi.fn();
    render(
      <>
        <DotReveal reducedMotion={false} onDone={() => undefined} />
        <button onClick={underneath}>Hidden control</button>
      </>,
    );
    const button = screen.getByRole('button', { name: 'Hidden control' });
    fireEvent.pointerDown(button);
    fireEvent.click(button);
    expect(underneath).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(underneath).toHaveBeenCalledTimes(1);
  });
});
