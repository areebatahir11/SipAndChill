'use client';
import { useCallback, useState } from 'react';

const KEY = 'pos.mainCategory';

/** Remembers which side of the menu this counter was on (a cafe-side tablet stays on Cafe). Storage is optional. */
export default function useMainTab() {
  const [tab, setTab] = useState(() => {
    try { return window.localStorage.getItem(KEY) ?? ''; } catch { return ''; }
  });
  const remember = useCallback((id) => {
    setTab(id);
    try { window.localStorage.setItem(KEY, id); } catch { /* private mode: just not remembered */ }
  }, []);
  return [tab, remember];
}
