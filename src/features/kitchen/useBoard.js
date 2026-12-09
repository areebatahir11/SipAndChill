'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api-client';
import { nextDelay, POLL, shouldPause } from '@/lib/kitchen/polling.mjs';

const TIMEOUT_MS = 10000;
const withTimeout = (promise) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('The server is not answering.')), TIMEOUT_MS))]);

/**
 * The live board, refreshed by polling. One request at a time; a slow older answer never overwrites a newer one.
 * poll: the pace profile (lib/kitchen/polling): fast while orders are open, slower when the board is empty, and a long
 *       idle screen pauses itself (`paused`) until someone calls `resume`.
 * background: keep polling while the tab is hidden (kitchen screens must; viewers need not).
 */
export default function useBoard({ enabled = true, poll = POLL.cook, background = false } = {}) {
  const [state, setState] = useState({ board: null, error: '', lastOk: null, skew: 0 });
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [paused, setPaused] = useState(false);
  const seq = useRef(0);
  const inFlight = useRef(false);
  const timer = useRef(null);
  const boardRef = useRef(null);
  const failing = useRef(false);
  const lastActive = useRef(Date.now()); // last time somebody touched the screen or an order was open
  const pausedRef = useRef(false);
  const stopped = useRef(true);
  const schedule = useRef(() => {});

  const load = useCallback(async () => {
    const mine = ++seq.current;
    inFlight.current = true;
    try {
      const board = await withTimeout(api('/api/kitchen/tickets'));
      if (mine === seq.current) { boardRef.current = board; failing.current = false; setState({ board, error: '', lastOk: Date.now(), skew: new Date(board.now).getTime() - Date.now() }); }
    } catch (e) {
      if (mine === seq.current) { failing.current = true; setState((s) => ({ ...s, error: e.message })); }
    } finally {
      if (mine === seq.current) { inFlight.current = false; schedule.current(); } // the next poll is timed from the answer that just arrived
    }
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    stopped.current = false;
    const tick = async () => {
      if (!inFlight.current && (background || document.visibilityState === 'visible')) await load();
      else schedule.current();
    };
    schedule.current = () => {
      clearTimeout(timer.current);
      if (stopped.current || pausedRef.current) return;
      const hasOpen = (boardRef.current?.tickets.length ?? 0) > 0;
      if (hasOpen) lastActive.current = Date.now();
      if (shouldPause(poll, { hasOpen, idleForMs: Date.now() - lastActive.current })) { pausedRef.current = true; setPaused(true); return; }
      timer.current = setTimeout(tick, nextDelay(poll, { hasOpen, failing: failing.current }));
    };
    const touch = () => { lastActive.current = Date.now(); };
    const wake = () => {
      if (document.visibilityState !== 'visible') return;
      touch();
      if (!pausedRef.current) load();
    };
    const online = () => { if (!pausedRef.current) load(); };
    load();
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', online);
    for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, touch, { passive: true });
    return () => {
      stopped.current = true; clearTimeout(timer.current);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', online);
      for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.removeEventListener(ev, touch);
    };
  }, [enabled, poll, background, load]);

  const act = useCallback(async (id, action) => {
    lastActive.current = Date.now();
    setBusyId(id); setActionError('');
    try { await withTimeout(api(`/api/kitchen/tickets/${id}`, { method: 'PATCH', body: { action } })); } catch (e) { setActionError(e.message); }
    await load();
    setBusyId(null);
  }, [load]);

  /** Starts polling again after an automatic pause. */
  const resume = useCallback(() => {
    lastActive.current = Date.now();
    pausedRef.current = false; setPaused(false);
    load();
  }, [load]);

  return { ...state, actionError, busyId, act, reload: load, paused, resume };
}

/** Re-renders every second for the timers; skew keeps them right on a device whose clock is wrong. */
export function useNow(skew = 0) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  return now + skew;
}
