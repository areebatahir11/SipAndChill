'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api-client';

const TIMEOUT_MS = 10000;
const withTimeout = (promise) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('The server is not answering.')), TIMEOUT_MS))]);

/**
 * The live board, refreshed by polling. One request at a time; a slow older answer never overwrites a newer one.
 * background: keep polling while the tab is hidden (kitchen screens must; viewers need not).
 */
export default function useBoard({ enabled = true, everyMs = 4000, background = false } = {}) {
  const [state, setState] = useState({ board: null, error: '', lastOk: null, skew: 0 });
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const seq = useRef(0);
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    inFlight.current = true;
    try {
      const board = await withTimeout(api('/api/kitchen/tickets'));
      if (mine === seq.current) setState({ board, error: '', lastOk: Date.now(), skew: new Date(board.now).getTime() - Date.now() });
    } catch (e) {
      if (mine === seq.current) setState((s) => ({ ...s, error: e.message }));
    } finally {
      if (mine === seq.current) inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    let stopped = false;
    let timer;
    const tick = async () => {
      if (!inFlight.current && (background || document.visibilityState === 'visible')) await load();
      if (!stopped) timer = setTimeout(tick, everyMs);
    };
    const wake = () => { if (document.visibilityState === 'visible') load(); };
    load().finally(() => { if (!stopped) timer = setTimeout(tick, everyMs); });
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); window.removeEventListener('online', wake); };
  }, [enabled, everyMs, background, load]);

  const act = useCallback(async (id, action) => {
    setBusyId(id); setActionError('');
    try { await withTimeout(api(`/api/kitchen/tickets/${id}`, { method: 'PATCH', body: { action } })); } catch (e) { setActionError(e.message); }
    await load();
    setBusyId(null);
  }, [load]);

  return { ...state, actionError, busyId, act, reload: load };
}

/** Re-renders every second for the timers; skew keeps them right on a device whose clock is wrong. */
export function useNow(skew = 0) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  return now + skew;
}
