import { after } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { HttpError } from '@/lib/http';
import { localDateString } from '@/lib/orders/dates.mjs';
import { dateRangeProblem, percentText, rangesOverlap, targetType } from '@/lib/promotions/category-discounts.mjs';
import { audit } from '@/modules/auth/audit';

// Discounts managed by the BUSINESS OWNER (and managers) for their own shop: a percentage off the whole menu, one main
// category, or one category, between two dates. The tenant ALWAYS comes from the signed-in session (auth.tenantId), never from
// the request, and every query below filters by it. The database also enforces it: (categoryId, tenantId) and
// (mainCategoryId, tenantId) are composite foreign keys, so a discount can never point at another business's menu.
//
// Speed: the page loads everything in ONE parallel round trip; create = 2 round trips (overlap check, insert), pause/edit of
// the percentage/note = 1, delete = 1; the audit row is written after the response has been sent.

const day = (d) => d.toISOString().slice(0, 10);
const NOT_FOUND = new HttpError(404, 'Discount not found.', 'NOT_FOUND');
const include = { category: { select: { name: true } }, mainCategory: { select: { name: true } } };
const nameOf = (r) => r.category?.name ?? r.mainCategory?.name ?? 'All categories';

/** Plain, serialisable shape for the browser. Status (running / upcoming / paused / ended) is worked out in the browser from the dates, so it never goes stale. */
function toDiscount(r) {
  return {
    id: r.id,
    targetType: targetType(r), // ALL | MAIN | CATEGORY
    targetId: r.categoryId ?? r.mainCategoryId ?? null,
    targetName: nameOf(r),
    percent: percentText(r.percentH),
    startDate: day(r.startDate),
    endDate: day(r.endDate),
    isActive: r.isActive,
    note: r.note,
  };
}

/** Best-effort audit trail written AFTER the response is sent (never slows the click, never breaks the action). */
function log(auth, action, row, metadata) {
  const entry = { tenantId: auth.tenantId, userId: auth.user.id, action, entity: 'CategoryDiscount', entityId: row.id, metadata: { target: nameOf(row), percent: percentText(row.percentH), startDate: day(row.startDate), endDate: day(row.endDate), ...metadata } };
  try { after(() => audit(entry)); } catch { return audit(entry); }
}

/** Everything the Discounts page needs, in one parallel round trip. */
export async function loadDiscountsPage(tenantId, now = new Date()) {
  const [categories, mainCategories, rows] = await Promise.all([
    prisma.category.findMany({ where: { tenantId }, orderBy: { name: 'asc' }, select: { id: true, name: true, isActive: true, mainCategory: { select: { name: true } } } }),
    prisma.mainCategory.findMany({ where: { tenantId }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], select: { id: true, name: true, icon: true, isActive: true } }),
    prisma.categoryDiscount.findMany({ where: { tenantId }, include, orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }] }),
  ]);
  return {
    today: localDateString(now),
    categories: categories.map((c) => ({ id: c.id, name: c.name, isActive: c.isActive, mainCategory: c.mainCategory?.name ?? null })),
    mainCategories,
    discounts: rows.map(toDiscount),
  };
}

/** Two live offers on the SAME target (same category, same main category, or both whole-menu) must not share a day: the owner would not know which applies. Different targets may overlap: the best percentage wins per item. */
async function assertNoOverlap(tenantId, target, startDate, endDate, ownId = null) {
  const clash = await prisma.categoryDiscount.findFirst({
    where: { tenantId, categoryId: target.categoryId, mainCategoryId: target.mainCategoryId, isActive: true, ...(ownId ? { id: { not: ownId } } : {}), startDate: { lte: endDate }, endDate: { gte: startDate } },
    select: { startDate: true, endDate: true, percentH: true },
  });
  if (clash && rangesOverlap({ startDate: day(startDate), endDate: day(endDate) }, { startDate: day(clash.startDate), endDate: day(clash.endDate) })) {
    throw new HttpError(409, `There is already a ${percentText(clash.percentH)}% discount for this from ${day(clash.startDate)} to ${day(clash.endDate)}. Change or pause that one first.`, 'OVERLAP');
  }
}

const assertNotEnded = (endDate, now) => {
  if (day(endDate) < localDateString(now)) throw new HttpError(400, 'The end date has already passed. Choose today or a later date.', 'BAD_DATES');
};

export async function createDiscount(auth, { targetType: type, targetId, percent, startDate, endDate, note }, now = new Date()) {
  const tenantId = auth.tenantId;
  const target = { categoryId: type === 'CATEGORY' ? targetId : null, mainCategoryId: type === 'MAIN' ? targetId : null };
  assertNotEnded(endDate, now);
  await assertNoOverlap(tenantId, target, startDate, endDate);
  let row;
  try {
    row = await prisma.categoryDiscount.create({ data: { tenantId, ...target, percentH: percent, startDate, endDate, note: note ?? null, createdById: auth.user.id }, include });
  } catch (e) {
    // The composite foreign key refuses a category / main category that is not this business's own: no separate lookup needed.
    if (e?.code === 'P2003') throw new HttpError(400, 'Choose a category from your own menu.', 'BAD_TARGET');
    throw e;
  }
  log(auth, 'discount.created', row, { targetType: type });
  return toDiscount(row);
}

export async function updateDiscount(auth, id, input, now = new Date()) {
  const tenantId = auth.tenantId;
  const touchesDates = Boolean(input.startDate || input.endDate);
  // The saved row is only needed to re-check dates / overlap: pausing, or changing just the percentage or note, is ONE query.
  if (touchesDates || input.isActive === true) {
    const current = await prisma.categoryDiscount.findFirst({ where: { id, tenantId }, select: { categoryId: true, mainCategoryId: true, startDate: true, endDate: true, isActive: true } });
    if (!current) throw NOT_FOUND;
    const startDate = input.startDate ?? current.startDate;
    const endDate = input.endDate ?? current.endDate;
    const rangeError = dateRangeProblem(day(startDate), day(endDate));
    if (rangeError) throw new HttpError(400, rangeError, 'BAD_DATES');
    if (touchesDates) assertNotEnded(endDate, now);
    if (input.isActive ?? current.isActive) await assertNoOverlap(tenantId, { categoryId: current.categoryId, mainCategoryId: current.mainCategoryId }, startDate, endDate, id);
  }
  const data = {
    ...(input.percent !== undefined ? { percentH: input.percent } : {}),
    ...(input.startDate ? { startDate: input.startDate } : {}),
    ...(input.endDate ? { endDate: input.endDate } : {}),
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    ...(input.note !== undefined ? { note: input.note } : {}),
  };
  let row;
  try {
    row = await prisma.categoryDiscount.update({ where: { id, tenantId }, data, include }); // matches only THIS business's row
  } catch (e) {
    if (e?.code === 'P2025') throw NOT_FOUND;
    throw e;
  }
  log(auth, 'discount.updated', row, { changed: Object.keys(input) });
  return toDiscount(row);
}

/** Orders already placed keep the discount they got (it is saved on the order), so deleting an offer is always safe. */
export async function deleteDiscount(auth, id) {
  let row;
  try {
    row = await prisma.categoryDiscount.delete({ where: { id, tenantId: auth.tenantId }, include });
  } catch (e) {
    if (e?.code === 'P2025') throw NOT_FOUND;
    throw e;
  }
  log(auth, 'discount.deleted', row, {});
}
