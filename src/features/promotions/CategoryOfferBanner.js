import { shortLabel } from '@/lib/promotions/category-discounts.mjs';

const fmt = (ymd) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/**
 * One line per offer: "10% OFF Burgers · until 12 Dec" (the target is a category, a main category such as Cafe, or the whole menu). Running offers first, then the next one that starts later.
 * Status is written in words, not colour alone. Renders nothing when there is no offer.
 */
export default function CategoryOfferBanner({ running, upcoming, className = '' }) {
  const next = upcoming[0] ?? null;
  const rows = [...running.map((d) => ({ d, live: true })), ...(next ? [{ d: next, live: false }] : [])];
  if (rows.length === 0) return null;
  return (
    <div role="status" className={`flex flex-wrap items-center gap-2 rounded-3xl border border-rose bg-petal px-4 py-3 text-night ${className}`}>
      {rows.map(({ d, live }) => (
        <span key={d.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="rounded-full bg-berry px-3 py-0.5 text-sm font-bold text-white">{shortLabel(d.percentH)}</span>
          <b className="text-[15px]">{d.targetName}</b>
          <span className="text-[13.5px] text-graphite">{live ? `until ${fmt(d.endDate)} · applied automatically` : `starts ${fmt(d.startDate)}`}</span>
        </span>
      ))}
    </div>
  );
}
