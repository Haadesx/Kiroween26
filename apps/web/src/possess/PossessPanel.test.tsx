// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PossessPanel } from './PossessPanel';

// Feature: web-test-hardening, Requirement 12.2, 12.3

afterEach(cleanup);

function summary(): HTMLElement {
  return screen.getByText('Try it with your keyboard', { selector: 'summary' });
}

describe('PossessPanel', () => {
  it('mounts no fixture until the visitor opens it', () => {
    render(<PossessPanel taskId="cursed-checkout" />);
    expect(screen.queryByTestId('possess-frame')).toBeNull();
    expect(summary().closest('details')?.open).toBe(false);
  });

  it('opens the same-origin fixture with a descriptive title, and Leave closes it and returns focus to the summary', async () => {
    render(<PossessPanel taskId="cursed-checkout" />);
    fireEvent.click(summary());
    const frame = await waitFor(() => screen.getByTestId('possess-frame'));
    expect(frame.getAttribute('src')).toBe('/fixtures/cursed-checkout/');
    expect(frame.getAttribute('title')).toBe('Cursed Checkout — press Tab to walk it with your own keyboard');

    fireEvent.click(screen.getByRole('button', { name: 'Leave the demo' }));
    await waitFor(() => expect(screen.queryByTestId('possess-frame')).toBeNull());
    expect(document.activeElement).toBe(summary());
    expect(summary().closest('details')?.open).toBe(false);
  });

  it.each([
    ['cursed-checkout', /swallows the first Escape/, '/fixtures/cursed-checkout/'],
    [
      'cursed-checkout-fixed',
      /closes the popup on Escape and hands the keyboard back/,
      '/fixtures/cursed-checkout/?fixed=1',
    ],
    ['haunted-settings', /Escape closes this popup and returns the keyboard/, '/fixtures/haunted-settings/'],
  ] as const)('describes the Escape behaviour of %s and loads its own fixture', async (taskId, note, src) => {
    render(<PossessPanel taskId={taskId} />);
    expect(screen.getByText(note)).toBeTruthy();
    fireEvent.click(summary());
    const frame = await waitFor(() => screen.getByTestId('possess-frame'));
    expect(frame.getAttribute('src')).toBe(src);
  });

  it('never claims a trap for the fixed shop or the settings popup', () => {
    const { rerender } = render(<PossessPanel taskId="cursed-checkout-fixed" />);
    expect(screen.queryByText(/traps the keyboard/)).toBeNull();
    rerender(<PossessPanel taskId="haunted-settings" />);
    expect(screen.queryByText(/traps the keyboard/)).toBeNull();
    expect(screen.getByTestId('possess-status').textContent).toBe('');
  });
});
