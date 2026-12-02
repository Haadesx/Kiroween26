import { useCallback, useEffect, useState } from 'react';

export type HighContrast = readonly [boolean, () => void];

/**
 * Sets `data-theme="high-contrast"` on <html> so every surface, border and focus ring follows
 * the theme variables in src/theme/base.css. The toggle renders `aria-pressed`, so the state
 * is programmatically readable, not just visible.
 */
export function useHighContrast(): HighContrast {
  const [on, setOn] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = on ? 'high-contrast' : 'normal';
  }, [on]);

  const toggle = useCallback(() => setOn((current) => !current), []);

  return [on, toggle];
}
