import { prisma } from '@/lib/db/prisma';
import { businessDay } from '@/lib/orders/dates.mjs';
import { fullLabel } from '@/lib/promotions/category-discounts.mjs';

const day = (d) => d.toISOString().slice(0, 10);

/**
 * Discounts (category, main category or whole menu) of ONE business that are running today or start later (never ended, never paused), in the plain shape
 * lib/promotions/category-discounts.mjs works with. `db` may be a transaction client.
 *   includeUpcoming=false -> only the ones running today (used when an order is saved: the server's own clock decides)
 *   includeUpcoming=true  -> also the ones starting later (sent to the POS so the screen switches over at midnight by itself)
 * Every query carries tenantId: one business's discounts can never reach another business's orders or POS.
 */
export async function loadCategoryDiscounts(db, tenantId, { now = new Date(), includeUpcoming = false } = {}) {
  const today = businessDay(now);
  const rows = await db.categoryDiscount.findMany({
    where: { tenantId, isActive: true, endDate: { gte: today }, ...(includeUpcoming ? {} : { startDate: { lte: today } }) },
    select: { id: true, categoryId: true, mainCategoryId: true, percentH: true, startDate: true, endDate: true, category: { select: { name: true } }, mainCategory: { select: { name: true } } },
    orderBy: { startDate: 'asc' },
  });
  return rows.map((r) => ({
    id: r.id,
    categoryId: r.categoryId,
    mainCategoryId: r.mainCategoryId,
    percentH: r.percentH,
    startDate: day(r.startDate),
    endDate: day(r.endDate),
    targetName: r.category?.name ?? r.mainCategory?.name ?? 'Whole menu', // shown on the counter banner
    label: fullLabel(r.percentH, r.category?.name ?? r.mainCategory?.name ?? ''), // saved on the order: "10% OFF Burgers", "10% OFF Cafe" or just "10% OFF" for the whole menu
  }));
}
