'use client';
import { useEffect, useMemo, useState } from 'react';
import { isRunning, withWindow } from '@/lib/promotions/promotions.mjs';
import { priceLines, rateFor, salePriceMinorH } from '@/lib/promotions/category-discounts.mjs';

/**
 * Everything the counter needs to show prices: the menu-wide promotion plus this business's category discounts.
 * Dates are re-checked every 30 s, so an offer appears at midnight on its first day and disappears at midnight after its
 * last day without anyone reloading the page. DISPLAY ONLY: the server works out the real discount when the order is saved,
 * with the same functions (lib/promotions/category-discounts.mjs).
 *
 *   rateFor(item)                  -> { percentH, short, label } for an item ({ categoryId, mainCategoryId }) right now, or null
 *   salePrice(priceMinor, item)    -> unit price in paisa after the discount
 *   price(lines)                   -> { discountMinor, label } for [{ unitPriceMinor, quantity, categoryId, mainCategoryId }]
 *   running / upcomingDiscounts    -> offers to announce: [{ id, targetName, percentH, startDate, endDate }]
 */
export default function usePricing(promotion, categoryDiscounts) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  return useMemo(() => {
    const at = new Date(now);
    const discounts = categoryDiscounts ?? [];
    const live = !!promotion && isRunning(promotion, at);
    const promo = live ? promotion : null;
    const opts = { promo, discounts, now: at };
    const isLive = (d) => isRunning(withWindow(d), at);
    return {
      promotion: promo, // the running menu-wide promotion, or null
      upcoming: !!promotion && !live && new Date(promotion.startsAt).getTime() > now ? promotion : null,
      rateFor: (item) => rateFor(item ?? null, opts),
      salePrice: (priceMinor, item) => {
        const r = rateFor(item ?? null, opts);
        return r ? salePriceMinorH(priceMinor, r.percentH) : priceMinor;
      },
      price: (lines) => priceLines(lines, opts),
      running: discounts.filter(isLive),
      upcomingDiscounts: discounts.filter((d) => !isLive(d) && new Date(withWindow(d).startsAt).getTime() > now),
    };
  }, [promotion, categoryDiscounts, now]);
}
