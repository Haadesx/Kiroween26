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

  it('swallows only the click that completes the dismissing primary press', () => {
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
    fireEvent.click(button, { detail: 1 });
    expect(underneath).not.toHaveBeenCalled();
    fireEvent.click(button, { detail: 1 });
    expect(underneath).toHaveBeenCalledTimes(1);
  });

  const mountOverButton = () => {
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
    return { underneath, button: screen.getByRole('button', { name: 'Hidden control' }) };
  };

  it('still swallows the click of a long press, then lets the next click through', async () => {
    const { underneath, button } = mountOverButton();
    fireEvent.pointerDown(button, { button: 0 });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 650));
    });
    fireEvent.pointerUp(button, { button: 0 });
    fireEvent.click(button, { detail: 1 });
    expect(underneath).not.toHaveBeenCalled();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    fireEvent.click(button);
    expect(underneath).toHaveBeenCalledTimes(1);
  });

  it('never eats a later deliberate click after a right-click dismissal', async () => {
    const { underneath, button } = mountOverButton();
    fireEvent.pointerDown(button, { button: 2 });
    fireEvent.pointerUp(button, { button: 2 });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));
    });
    fireEvent.click(button);
    expect(underneath).toHaveBeenCalledTimes(1);
  });

  it('lets a keyboard activation through while the dismissing press is still held', () => {
    const { underneath, button } = mountOverButton();
    fireEvent.pointerDown(button, { button: 0 });
    // Enter or Space on a focused control dispatches a click with detail 0: a different gesture.
    fireEvent.click(button, { detail: 0 });
    expect(underneath).toHaveBeenCalledTimes(1);
    // The held press is still guarded: its own click is swallowed when it lands.
    fireEvent.pointerUp(button, { button: 0 });
    fireEvent.click(button, { detail: 1 });
    expect(underneath).toHaveBeenCalledTimes(1);
  });
});
