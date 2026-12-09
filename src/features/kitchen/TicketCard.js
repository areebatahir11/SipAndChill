'use client';
import { ACTIONS, ageLevel, ageText, STATUS, STATUS_LABEL } from '@/lib/kitchen/rules.mjs';

const TIMER = { ok: 'bg-sand text-night', warn: 'bg-[#ffd977] text-night', late: 'bg-berry text-white' };
const EDGE = { NEW: 'border-berry', PREPARING: 'border-falsa', READY: 'border-moss', CANCELLED: 'border-berry', SERVED: 'border-peach' };
const BUTTON = { accept: 'bg-night text-white', ready: 'bg-moss text-white', serve: 'bg-sand text-night', seen: 'bg-berry text-white' };

/** One station's part of one order, sized to be read from across the kitchen. */
export default function TicketCard({ ticket: t, now, actions, busy, onAct, showStation }) {
  const cancelled = t.status === STATUS.CANCELLED;
  const level = ageLevel(t.createdAt, now, t);
  const ringing = actions.length > 0 && (t.status === STATUS.NEW || (cancelled && !t.cancelSeenAt));
  // Big number = this station's own count for the day. "Order #7" = the customer's receipt number across the whole shop.
  const local = t.stationNo ?? t.orderNo;
  const showOrderNo = t.stationNo != null && (showStation || t.stationNo !== t.orderNo);
  return (
    <article aria-label={`${showOrderNo ? `${t.stationName} number ${local}, order ${t.orderNo}` : `Order ${t.orderNo}`}, ${STATUS_LABEL[t.status]}`} className={`grid gap-3 rounded-3xl border-[3px] p-4 ${EDGE[t.status]} ${cancelled ? 'bg-petal' : 'bg-white'} ${ringing ? 'kds-ring' : ''}`}>
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="m-0 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="font-display text-[40px] font-extrabold leading-none tracking-tight">#{local}</span>
            {showOrderNo && <span className="rounded-full bg-night px-2.5 py-0.5 text-[14px] font-extrabold text-white">Order #{t.orderNo}</span>}
          </p>
          <p className="m-0 mt-1 truncate text-[13px] text-graphite">{showStation ? `${t.stationName} · ` : ''}{t.takenBy}</p>
        </div>
        {cancelled
          ? <span className="rounded-full bg-berry px-3 py-1 text-sm font-extrabold uppercase text-white">Cancelled</span>
          : <span className={`rounded-full px-3 py-1 font-display text-lg font-extrabold tabular-nums ${TIMER[level]}`} aria-label={`Waiting ${ageText(t.createdAt, now)}`}>{ageText(t.createdAt, now)}</span>}
      </header>

      <ul className={`m-0 grid list-none gap-2 border-y border-dashed border-taupe/60 p-0 py-3 ${cancelled ? 'line-through opacity-70' : ''}`}>
        {t.items.map((i) => (
          <li key={i.id} className="grid grid-cols-[auto_1fr] items-start gap-3">
            <b className="grid h-9 min-w-9 place-items-center rounded-xl bg-night px-2 font-display text-lg text-white">{i.quantity}×</b>
            <span className="min-w-0 break-words pt-1">
              <span className="block text-[19px] font-bold leading-tight">{i.name}</span>
              {i.details && <span className="block text-[14px] text-graphite">{i.details.split(', ').join(' · ')}</span>}
            </span>
          </li>
        ))}
      </ul>

      {t.remarks && <p className="m-0 whitespace-pre-wrap break-words rounded-2xl bg-[#fff1c2] px-3 py-2 text-[16px] font-bold text-night">📝 {t.remarks}</p>}
      {t.otherItems > 0 && <p className="m-0 text-[13px] text-graphite">+ {t.otherItems} more item{t.otherItems === 1 ? '' : 's'} in this order made elsewhere</p>}

      {actions.map((a) => (
        <button key={a} type="button" disabled={busy} onClick={() => onAct(t.id, a)}
          className={`min-h-14 w-full cursor-pointer rounded-2xl px-4 py-3 font-display text-lg font-extrabold transition active:scale-[.98] disabled:cursor-wait disabled:opacity-50 ${BUTTON[a]}`}>
          {busy ? 'Saving…' : ACTIONS[a].label}
        </button>
      ))}
    </article>
  );
}
