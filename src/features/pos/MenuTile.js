'use client';
import ProductThumb from '@/features/products/ProductThumb';
import { money } from '@/lib/format';
import { fromMinor, toMinor } from '@/lib/money.mjs';
import { dealContents, isDeal } from '@/lib/menu/deals.mjs';
import { salePriceMinorH } from '@/lib/promotions/category-discounts.mjs';

/**
 * Columns are sized by the room the grid actually has (not by the browser width), and never narrower than 8.5rem (9.25rem from tablet size up; two tiles per row on a phone):
 * so a tile always fits its words, on a small laptop, a 150%-scaled Windows PC or a big counter screen alike.
 */
export const MENU_GRID = 'grid gap-3 sm:gap-3.5 grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(9.25rem,1fr))]';

/**
 * One tappable menu item: a big picture (the shop's photo, or a drawn illustration), the name, the price, and a count badge
 * that shows how many are already in the order, so the cashier never has to look away from the menu.
 */
export default function MenuTile({ p, category, rate, qty, onAdd }) {
  // rate = the discount running on this item's category right now ({ percentH, short }) or null. Display only; the server decides the real price.
  const soldOut = p.maxServings === 0;
  const low = !soldOut && p.maxServings !== null && p.maxServings <= 5;
  const contents = isDeal(p.name, category) ? dealContents(p.description) : []; // what is inside a deal, always visible
  const price = rate ? money(fromMinor(salePriceMinorH(toMinor(p.price), rate.percentH))) : money(p.price);
  return (
    <button type="button" disabled={soldOut} onClick={() => onAdd(p)}
      aria-label={`Add ${p.name}, ${price}${contents.length ? `, includes ${contents.join(', ')}` : ''}${qty ? `, ${qty} in order` : ''}`}
      className={`group relative flex min-w-0 cursor-pointer flex-col overflow-hidden ${contents.length ? 'col-span-2' : ''} rounded-[24px] p-1.5 text-left shadow-soft ring-2 transition duration-150 enabled:hover:-translate-y-0.5 enabled:hover:shadow-lift enabled:active:translate-y-0 enabled:active:scale-[.97] disabled:cursor-not-allowed ${qty ? 'bg-mint ring-falsa' : 'bg-white ring-transparent'}`}>
      <span className="relative block overflow-hidden rounded-[18px]">
        <ProductThumb id={p.id} name={p.name} version={p.imageVersion} category={category}
          className={`${contents.length ? 'aspect-[16/9]' : 'aspect-[16/11]'} w-full transition-transform duration-300 group-hover:scale-105 ${soldOut ? 'grayscale' : ''}`} />
        {rate && !soldOut && <span className="absolute left-2 top-2 rounded-full bg-berry px-2 py-0.5 text-[11px] font-bold text-white">{rate.short}</span>}
        {low && <span className="absolute bottom-2 left-2 rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-semibold text-night">Only {p.maxServings} left</span>}
        {soldOut && <span className="absolute inset-0 grid place-items-center bg-night/55 text-base font-bold text-white">Out of stock</span>}
        {qty > 0 && <span key={qty} className="pop absolute right-2 top-2 grid h-7 min-w-7 place-items-center rounded-full bg-night px-1.5 text-xs font-bold text-white shadow-lg" aria-hidden>{qty}</span>}
      </span>
      <span className="grid min-w-0 flex-1 gap-1.5 px-1.5 pb-1 pt-2.5">
        <span className="line-clamp-2 min-w-0 break-words text-[13.5px] font-semibold leading-tight">{p.name}</span>
        {contents.length > 0 && (
          <span className="grid gap-0.5 rounded-2xl bg-blush px-2.5 py-2">
            {contents.map((line, i) => <span key={i} className="flex gap-1.5 break-words text-[12.5px] leading-snug text-graphite"><span aria-hidden>•</span>{line}</span>)}
          </span>
        )}
        <span className="mt-auto flex min-w-0 items-center justify-between gap-1.5">
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
            <span className="whitespace-nowrap font-display text-[16px] font-extrabold tracking-tight">{price}</span>
            {rate && <s className="whitespace-nowrap text-[12px] text-graphite/70" aria-label="regular price">{money(p.price)}</s>}
          </span>
          {!soldOut && <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sand text-xl font-medium leading-none text-night transition-colors group-hover:bg-night group-hover:text-sand">+</span>}
        </span>
      </span>
    </button>
  );
}
