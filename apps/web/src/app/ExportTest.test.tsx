// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ExportTest } from './ExportTest';
import { SPEC_MIME, specBlob } from '../trace/specs';

// Feature: web-test-hardening, Requirement 13.2, 13.3

beforeEach(() => {
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: vi.fn(() => 'blob:x') });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: vi.fn() });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('ExportTest', () => {
  it('promises a test that fails while the trap is there and passes once it is fixed, for a golden trace', () => {
    render(<ExportTest taskId="cursed-checkout" hasTrace source="golden" />);
    expect(screen.getByText(/fails while the trap is there and passes once it is fixed/)).toBeTruthy();
  });

  it('says a sample-based test repeats the sample keys', () => {
    render(<ExportTest taskId="cursed-checkout" hasTrace source="sample" />);
    expect(screen.getByText(/repeats the keys recorded in the sample/)).toBeTruthy();
    expect(screen.queryByText(/passes once it is fixed/)).toBeNull();
  });

  it('says a real-library test only checks the goal, and passes on the broken page too', () => {
    render(<ExportTest taskId="monaco-tab-trapping" hasTrace source="real-world" />);
    expect(screen.getByText(/only checks that the goal can be reached/)).toBeTruthy();
    expect(screen.getByText(/passes on the broken page too/)).toBeTruthy();
    expect(screen.queryByText(/passes once it is fixed/)).toBeNull();
  });

  it('keeps the download status with the task that produced it', () => {
    const { rerender } = render(<ExportTest taskId="cursed-checkout" hasTrace source="golden" />);
    fireEvent.click(screen.getByRole('button', { name: 'Export test' }));
    expect(screen.getByTestId('export-status').textContent).toBe('Download requested: cursed-checkout.spec.ts');

    rerender(<ExportTest taskId="haunted-settings" hasTrace source="golden" />);
    expect(screen.getByTestId('export-status').textContent).toBe('');

    rerender(<ExportTest taskId="cursed-checkout" hasTrace source="golden" />);
    expect(screen.getByTestId('export-status').textContent).toBe('Download requested: cursed-checkout.spec.ts');
  });
});

describe('specBlob', () => {
  it('serves each task spec as TypeScript under its own file name', () => {
    for (const taskId of ['cursed-checkout', 'cursed-checkout-fixed', 'haunted-settings'] as const) {
      const payload = specBlob(taskId);
      expect(payload?.fileName).toBe(`${taskId}.spec.ts`);
      expect(payload?.blob.type).toBe(SPEC_MIME);
    }
  });
});
