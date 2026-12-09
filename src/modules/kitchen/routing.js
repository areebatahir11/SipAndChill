// The small part of the Kitchen Display that the order flow touches. Every query carries tenantId.
import { prisma } from '@/lib/db/prisma';
import { dealContents, isDeal } from '@/lib/menu/deals.mjs';
import { buildTickets, OPEN_STATUSES, STATUS } from '@/lib/kitchen/rules.mjs';

/** P2021 = the table does not exist yet (code deployed before the migration). Selling must keep working. */
const tablesMissing = (e) => e?.code === 'P2021';

/** Routing rules of this business's active stations. Empty for every business that does not use a kitchen screen. */
export async function loadKitchenRoutes(tenantId) {
  try {
    const rows = await prisma.kitchenRoute.findMany({
      where: { tenantId, station: { isActive: true } },
      select: { stationId: true, mainCategoryId: true, categoryId: true, station: { select: { name: true } } },
    });
    return rows.map(({ station, ...r }) => ({ ...r, stationName: station.name }));
  } catch (e) {
    if (tablesMissing(e)) { console.error('[kitchen] tables missing: run `npx prisma migrate deploy`'); return []; }
    throw e;
  }
}

/** Should this business see kitchen things at all? True once it has a station. Never breaks a page. */
export async function hasKitchen(tenantId) {
  try {
    return (await prisma.kitchenStation.count({ where: { tenantId } })) > 0;
  } catch (e) {
    console.error('[kitchen] could not check stations', e?.code ?? e);
    return false;
  }
}

/** Runs inside the order transaction. products = Map(productId -> product with category), lines = [{ productId, quantity }]. */
export async function createKitchenTickets(tx, auth, order, lines, products, routes) {
  if (!routes.length) return;
  const categoryIds = [...new Set(lines.map((l) => products.get(l.productId).categoryId).filter(Boolean))];
  const categories = categoryIds.length ? await tx.category.findMany({ where: { tenantId: auth.tenantId, id: { in: categoryIds } }, select: { id: true, name: true } }) : [];
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));
  const tickets = buildTickets(lines.map((l) => {
    const p = products.get(l.productId);
    const deal = isDeal(p.name, categoryName.get(p.categoryId) ?? '');
    return { name: p.name, details: deal ? dealContents(p.description).join(', ') : null, quantity: l.quantity, categoryId: p.categoryId, mainCategoryId: p.category?.mainCategoryId ?? null };
  }), routes);
  for (const { items, ...ticket } of tickets) {
    // Each station counts its own tickets per business day (#1, #2...). Safe without extra locking: createOrder already holds
    // this tenant's settings row lock, so two orders never get here at the same time; the unique index is the backstop.
    const last = await tx.kitchenTicket.aggregate({ where: { tenantId: auth.tenantId, stationId: ticket.stationId, businessDate: order.businessDate }, _max: { stationNo: true } });
    const stationNo = (last._max.stationNo ?? 0) + 1;
    await tx.kitchenTicket.create({ data: { ...ticket, stationNo, businessDate: order.businessDate, tenantId: auth.tenantId, orderId: order.id, createdAt: order.createdAt, items: { create: items } } });
  }
}

/** Runs inside the cancel transaction: open tickets turn into a cancellation the kitchen has to confirm. */
export async function cancelKitchenTickets(tx, tenantId, orderId) {
  await tx.kitchenTicket.updateMany({ where: { tenantId, orderId, status: { in: [...OPEN_STATUSES] } }, data: { status: STATUS.CANCELLED, cancelledAt: new Date() } });
}
