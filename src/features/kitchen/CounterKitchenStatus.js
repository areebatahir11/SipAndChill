'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Alert } from '@/components/ui';
import { useAuth } from '@/components/layout/AuthProvider';
import { PERMISSIONS as P } from '@/lib/permissions/codes.mjs';
import { actionsFor, ageText, STATUS, STATUS_LABEL } from '@/lib/kitchen/rules.mjs';
import { POLL } from '@/lib/kitchen/polling.mjs';
import useBoard, { useNow } from './useBoard';
import { createSound } from './sound';
import './kitchen.css';

const ORDER = { READY: 0, PREPARING: 1, NEW: 2 };
const CHIP = { READY: 'border-moss bg-sand', PREPARING: 'border-falsa bg-white', NEW: 'border-peach bg-white' };

/** Kitchen progress on Take Orders. Renders nothing (and asks the server nothing) for shops without a kitchen screen. */
export default function CounterKitchenStatus({ refreshKey }) {
  const { can, kitchen } = useAuth();
  if (!kitchen || !can(P.KITCHEN_VIEW) || can(P.KITCHEN_PREPARE)) return null;
  return <StatusStrip refreshKey={refreshKey} />;
}

function StatusStrip({ refreshKey }) {
  const { can, permissions } = useAuth();
  const serves = can(P.KITCHEN_SERVE);
  const { board, error, skew, actionError, busyId, act, reload } = useBoard({ poll: POLL.counter });
  const now = useNow(skew);
  const [confirmId, setConfirmId] = useState(null);
  const sound = useRef(null);
  const announced = useRef(null);
  const strip = useRef(null);
  const [offScreen, setOffScreen] = useState(false); // the floating reminder shows only once the strip is scrolled away

  useEffect(() => { if (refreshKey) reload(); }, [refreshKey, reload]);

  // Browsers allow sound only after the person has touched the page; taking an order does that.
  useEffect(() => {
    if (!serves) return undefined;
    const unlock = () => { sound.current ??= createSound(); sound.current.unlock(); };
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => { window.removeEventListener('pointerdown', unlock); sound.current?.close(); sound.current = null; };
  }, [serves]);

  const open = (board?.tickets ?? []).filter((t) => t.status in ORDER).sort((a, b) => ORDER[a.status] - ORDER[b.status] || new Date(a.createdAt) - new Date(b.createdAt));
  const ready = open.filter((t) => t.status === STATUS.READY);

  useEffect(() => {
    if (!board) return;
    const ids = board.tickets.filter((t) => t.status === STATUS.READY).map((t) => t.id);
    if (serves && announced.current && ids.some((id) => !announced.current.has(id))) { sound.current?.play('ready'); navigator.vibrate?.(250); }
    announced.current = new Set(ids);
  }, [board, serves]);

  useEffect(() => {
    if (!strip.current || !window.IntersectionObserver) return undefined;
    const watch = new IntersectionObserver(([e]) => setOffScreen(!e.isIntersecting));
    watch.observe(strip.current);
    return () => watch.disconnect();
  }, [open.length > 0]);

  useEffect(() => { if (!confirmId) return undefined; const t = setTimeout(() => setConfirmId(null), 4000); return () => clearTimeout(t); }, [confirmId]);

  if (!board) return error ? <Alert className="mb-4">Kitchen status is not available: {error}</Alert> : null;
  if (open.length === 0) return null;

  // Closing an order the kitchen has not marked ready needs a second tap.
  const serve = (t) => { if (t.status !== STATUS.READY && confirmId !== t.id) { setConfirmId(t.id); return; } setConfirmId(null); act(t.id, 'serve'); };

  return (
    <section ref={strip} aria-label="Kitchen status" className="mb-4 rounded-3xl border border-peach bg-white p-3 shadow-soft">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="m-0 font-semibold" role="status">Kitchen · {open.length} open{ready.length > 0 && <span className="ml-2 rounded-full bg-moss px-3 py-0.5 text-sm font-bold text-white">{ready.length} ready</span>}</p>
        <Link href="/kitchen" className="text-sm font-medium underline">Open kitchen screen</Link>
      </div>
      {error && <p className="m-0 mb-2 px-1 text-sm font-semibold text-berry">Not updating: {error}</p>}
      {actionError && <Alert className="mb-2">{actionError}</Alert>}
      <ul className="slim-scroll m-0 flex list-none gap-2 overflow-x-auto p-1">
        {open.map((t) => (
          <li key={t.id} className={`flex shrink-0 items-center gap-3 rounded-2xl border-2 px-3 py-2 ${CHIP[t.status]} ${t.status === STATUS.READY && serves ? 'kds-ring' : ''}`}>
            <span className="leading-tight">
              <b className="block text-lg">#{t.orderNo} · {STATUS_LABEL[t.status]}</b>
              <small className="text-graphite">{t.stationName}{t.stationNo != null ? ` #${t.stationNo}` : ''} · {ageText(t.createdAt, now)}</small>
            </span>
            {serves && actionsFor(t, permissions).includes('serve') && (
              <button type="button" disabled={busyId === t.id} onClick={() => serve(t)}
                className={`cursor-pointer rounded-full px-4 py-2 text-sm font-bold disabled:opacity-50 ${t.status === STATUS.READY ? 'bg-night text-white' : confirmId === t.id ? 'bg-berry text-white' : 'bg-blush text-night ring-1 ring-peach'}`}>
                {confirmId === t.id ? 'Not ready yet. Tap again' : 'Served'}
              </button>
            )}
          </li>
        ))}
      </ul>
      {serves && ready.length > 0 && offScreen && (
        <button type="button" onClick={() => strip.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
          className="kds-ring fixed left-1/2 top-3 z-30 -translate-x-1/2 whitespace-nowrap cursor-pointer rounded-full bg-moss px-4 py-2.5 font-bold text-white">
          🔔 {ready.map((t) => `#${t.orderNo}`).slice(0, 3).join(', ')}{ready.length > 3 ? '…' : ''} ready
        </button>
      )}
    </section>
  );
}
