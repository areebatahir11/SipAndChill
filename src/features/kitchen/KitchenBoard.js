'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, ButtonLink, Card, PageHeader } from '@/components/ui';
import { useAuth } from '@/components/layout/AuthProvider';
import { PERMISSIONS as P } from '@/lib/permissions/codes.mjs';
import { actionsFor, ageText, alarmFor, STATUS } from '@/lib/kitchen/rules.mjs';
import { POLL, staleAfterMs } from '@/lib/kitchen/polling.mjs';
import useBoard, { useNow } from './useBoard';
import TicketCard from './TicketCard';
import { createSound } from './sound';
import './kitchen.css';

const COLUMNS = [[STATUS.NEW, 'New orders'], [STATUS.PREPARING, 'Preparing'], [STATUS.READY, 'Ready']];
const FILTER_KEY = 'kds_station';

export default function KitchenBoard() {
  const { can, permissions } = useAuth();
  const cooks = can(P.KITCHEN_PREPARE);
  const poll = cooks ? POLL.cook : POLL.viewer;
  const { board, error, lastOk, skew, actionError, busyId, act, paused, resume } = useBoard({ poll, background: cooks });
  const now = useNow(skew);

  const [station, setStation] = useState('all');
  const [tab, setTab] = useState(STATUS.NEW);
  const [focus, setFocus] = useState(false); // full screen: tablet, phone or the kitchen LED
  const [soundOn, setSoundOn] = useState(false);
  const [openedAt] = useState(() => Date.now());
  const sound = useRef(null);

  useEffect(() => { try { setStation(localStorage.getItem(FILTER_KEY) || 'all'); } catch {} }, []);
  const chooseStation = (id) => { setStation(id); try { localStorage.setItem(FILTER_KEY, id); } catch {} };
  const activeStation = board?.stations.some((s) => s.id === station) ? station : 'all';
  const shown = useCallback((t) => activeStation === 'all' || t.stationId === activeStation, [activeStation]);
  const tickets = useMemo(() => (board?.tickets ?? []).filter(shown), [board, shown]);
  const served = useMemo(() => (board?.served ?? []).filter(shown), [board, shown]);
  const cancelled = tickets.filter((t) => t.status === STATUS.CANCELLED);
  const inColumn = (status) => tickets.filter((t) => t.status === status);
  const fresh = inColumn(STATUS.NEW).length;
  const alarm = cooks ? alarmFor(tickets) : null;

  // A new order jumps into view on a phone, where only one column shows at a time.
  const seenNew = useRef(new Set());
  useEffect(() => {
    const ids = tickets.filter((t) => t.status === STATUS.NEW).map((t) => t.id);
    if (ids.some((id) => !seenNew.current.has(id))) setTab(STATUS.NEW);
    seenNew.current = new Set(ids);
  }, [tickets]);

  // Ring until somebody acknowledges.
  useEffect(() => {
    if (!alarm || !soundOn) return undefined;
    const ring = () => { sound.current?.play(alarm); navigator.vibrate?.([300, 120, 300]); };
    ring();
    const t = setInterval(ring, 2500);
    return () => clearInterval(t);
  }, [alarm, soundOn]);
  useEffect(() => () => sound.current?.close(), []);

  // The browser tab shows the count too.
  useEffect(() => {
    const before = document.title;
    if (fresh > 0) document.title = `(${fresh}) NEW ORDER · Kitchen`;
    return () => { document.title = before; };
  }, [fresh]);

  // Keep the screen awake while the kitchen screen is running (the browser drops the lock when the tab is hidden).
  useEffect(() => {
    if (!soundOn || !navigator.wakeLock) return undefined;
    let lock = null;
    let gone = false;
    const hold = async () => {
      if (document.visibilityState !== 'visible') return;
      try { const l = await navigator.wakeLock.request('screen'); if (gone) l.release(); else lock = l; } catch { /* battery saver may refuse */ }
    };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => { gone = true; document.removeEventListener('visibilitychange', hold); lock?.release().catch(() => {}); };
  }, [soundOn]);

  async function toggleSound() {
    if (soundOn) { setSoundOn(false); return; }
    sound.current ??= createSound();
    if (await sound.current.unlock()) { sound.current.play('ready'); setSoundOn(true); }
  }
  function toggleFocus() {
    const next = !focus;
    setFocus(next);
    // Real full screen where the browser has it; the covering layout below works everywhere (iPhone included).
    if (next) document.documentElement.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  }
  useEffect(() => {
    const onChange = () => { if (!document.fullscreenElement) setFocus(false); };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const offline = !paused && now - skew - (lastOk ?? openedAt) > staleAfterMs(poll, { hasOpen: (board?.tickets.length ?? 0) > 0 });
  const card = (t) => <TicketCard key={t.id} ticket={t} now={now} actions={actionsFor(t, permissions)} busy={busyId === t.id} onAct={act} showStation={(board?.stations.length ?? 0) > 1} />;

  const controls = (
    <>
      {cooks && <Button variant={soundOn ? 'accent' : 'primary'} aria-pressed={soundOn} onClick={toggleSound}>{soundOn ? '🔔 Sound on' : '▶ Start kitchen screen'}</Button>}
      <Button onClick={toggleFocus}>{focus ? 'Exit full screen' : '⛶ Full screen'}</Button>
      {can(P.KITCHEN_MANAGE) && !focus && <ButtonLink href="/kitchen/setup">Kitchen setup</ButtonLink>}
    </>
  );

  return (
    <div className={focus ? 'kds-focus fixed inset-0 z-[45] overflow-auto bg-blush p-3 md:p-5' : ''}>
      {focus
        ? <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h1 className="m-0 text-2xl font-extrabold">Kitchen Screen</h1><div className="flex flex-wrap gap-2">{controls}</div></div>
        : <PageHeader compact title="Kitchen Screen" sub={cooks ? 'New order? Acknowledge it, cook it, mark it ready.' : can(P.KITCHEN_SERVE) ? 'Status of your orders. Press Served when you hand one over.' : 'Live status from the kitchen (view only).'}>{controls}</PageHeader>}

      {(offline || (error && !board)) && (
        <div role="alert" className="mb-3 rounded-3xl bg-berry px-5 py-4 text-white">
          <p className="m-0 font-display text-xl font-extrabold">⚠ Not connected. New orders may be missing.</p>
          <p className="m-0">{error || 'Check the internet connection.'} {/sign in/i.test(error) && <a className="font-bold underline" href="/login">Sign in again</a>}</p>
        </div>
      )}
      {paused && (
        <button type="button" role="alert" onClick={resume} className="mb-3 w-full cursor-pointer rounded-3xl bg-berry px-5 py-4 text-left text-white">
          <span className="block font-display text-xl font-extrabold">⏸ Screen paused: not checking for new orders.</span>
          <span className="block">It stopped itself after a long time with no orders. Tap here to start again.</span>
        </button>
      )}
      {cooks && !soundOn && (
        <button type="button" onClick={toggleSound} className="mb-3 w-full cursor-pointer rounded-3xl border-2 border-dashed border-berry bg-petal px-5 py-4 text-left font-bold text-berry">
          🔕 Sound is off. Tap here to start the kitchen screen so new orders ring.
        </button>
      )}
      {actionError && <Alert className="mb-3">{actionError}</Alert>}

      {board && board.stations.length === 0 && (
        <Card className="grid justify-items-center gap-2 py-12 text-center">
          <p className="m-0 text-xl font-semibold">No kitchen station yet</p>
          <p className="m-0 max-w-md text-graphite">{can(P.KITCHEN_MANAGE) ? 'Create a station and choose which part of your menu it cooks. Orders for those items will appear here.' : 'Ask the owner or manager to set up a kitchen station.'}</p>
          {can(P.KITCHEN_MANAGE) && <ButtonLink href="/kitchen/setup" variant="primary" className="mt-2">Set up the kitchen</ButtonLink>}
        </Card>
      )}
      {!board && !error && <p className="text-graphite">Loading kitchen orders…</p>}

      {board && board.stations.length > 0 && (
        <>
          {board.stations.length > 1 && (
            <div className="slim-scroll mb-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Station">
              {[{ id: 'all', name: 'All stations' }, ...board.stations].map((s) => <Button key={s.id} size="sm" className="shrink-0" variant={activeStation === s.id ? 'primary' : 'secondary'} aria-pressed={activeStation === s.id} onClick={() => chooseStation(s.id)}>{s.name}</Button>)}
            </div>
          )}

          {cancelled.length > 0 && (
            <section role="alert" aria-label="Cancelled orders" className="mb-4">
              <h2 className="mb-2 text-lg font-extrabold text-berry">Stop: cancelled order{cancelled.length === 1 ? '' : 's'}</h2>
              <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,250px),1fr))]">{cancelled.map(card)}</div>
            </section>
          )}

          <div className="mb-3 grid grid-cols-3 gap-1.5 md:hidden" role="group" aria-label="Order status">
            {COLUMNS.map(([status, label]) => (
              <button key={status} type="button" aria-pressed={tab === status} onClick={() => setTab(status)}
                className={`cursor-pointer rounded-2xl px-2 py-2.5 text-sm font-bold ${tab === status ? 'bg-night text-white' : status === STATUS.NEW && fresh ? 'bg-berry text-white' : 'bg-white text-night ring-1 ring-peach'}`}>
                {label.replace(' orders', '')} ({inColumn(status).length})
              </button>
            ))}
          </div>

          <div className="grid items-start gap-3 md:grid-cols-3">
            {COLUMNS.map(([status, label]) => (
              <section key={status} aria-label={label} className={`${tab === status ? 'grid' : 'hidden'} content-start gap-3 md:grid`}>
                <h2 className={`m-0 hidden items-center justify-between rounded-2xl px-4 py-2.5 text-lg font-extrabold md:flex ${status === STATUS.NEW && fresh ? 'bg-berry text-white' : status === STATUS.READY ? 'bg-sand text-night' : 'bg-peach text-night'}`}>
                  {label}<span>{inColumn(status).length}</span>
                </h2>
                <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr))]">{inColumn(status).map(card)}</div>
                {inColumn(status).length === 0 && <p className="m-0 rounded-3xl border border-dashed border-taupe/60 px-4 py-8 text-center text-graphite">Nothing here</p>}
              </section>
            ))}
          </div>

          {served.length > 0 && (
            <details className="mt-5 rounded-3xl border border-peach bg-white px-5 py-3">
              <summary className="cursor-pointer font-semibold">Recently served ({served.length})</summary>
              <ul className="m-0 mt-2 grid list-none gap-1.5 p-0">
                {served.map((t) => <li key={t.id} className="flex justify-between gap-3 border-b border-blush pb-1.5 text-sm last:border-0"><span className="min-w-0 break-words"><b>#{t.stationNo ?? t.orderNo}</b>{t.stationNo != null && <> (Order #{t.orderNo})</>} · {t.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}</span><span className="shrink-0 text-graphite">took {ageText(t.createdAt, new Date(t.servedAt).getTime())}</span></li>)}
              </ul>
            </details>
          )}
        </>
      )}
    </div>
  );
}
