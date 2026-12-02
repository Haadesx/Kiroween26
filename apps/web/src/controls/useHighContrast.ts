import { useCallback, useLayoutEffect, useState } from 'react';

export type HighContrast = readonly [boolean, () => void];

/**
 * Sets `data-theme="high-contrast"` on <html> so every surface, border and focus ring follows
 * the theme variables in src/theme/base.css. The toggle renders `aria-pressed`, so the state
 * is programmatically readable, not just visible.
 *
 * useLayoutEffect, not useEffect: the attribute must already be there when the browser paints
 * the click, otherwise the first frame after the toggle shows the old theme.
 */
export function useHighContrast(): HighContrast {
  const [on, setOn] = useState(false);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = on ? 'high-contrast' : 'normal';
  }, [on]);

  const toggle = useCallback(() => setOn((current) => !current), []);

  return [on, toggle];
}
