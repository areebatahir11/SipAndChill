// Kitchen board and ticket actions. Tenant comes from the session; station and cashier limits are enforced here.
import { prisma } from '@/lib/db/prisma';
import { HttpError } from '@/lib/http';
import { audit } from '@/modules/auth/audit';
import { hasPermission, PERMISSIONS as P } from '@/lib/permissions/codes.mjs';
import { ACTIONS, allowedFrom, OPEN_STATUSES, OPEN_WINDOW_MS, STATUS, STATUS_LABEL } from '@/lib/kitchen/rules.mjs';

const RECENT_SERVED = 12;

/** Nothing about money ever leaves this function: kitchen screens get what to make, not what it costs. */
const select = {
  id: true, stationId: true, stationName: true, stationNo: true, status: true, otherItems: true,
  createdAt: true, acceptedAt: true, readyAt: true, servedAt: true, cancelledAt: true, cancelSeenAt: true,
  items: { select: { id: true, name: true, details: true, quantity: true }, orderBy: { name: 'asc' } },
  order: { select: { dailyNo: true, remarks: true, cashierName: true } },
  station: { select: { warnAfterMin: true, lateAfterMin: true } },
};

// orderNo = the number on the customer's receipt (whole order). stationNo = this station's own count for the day (null on tickets older than station numbers).
const toTicket = ({ order, station, ...t }) => ({
  ...t, orderNo: order.dailyNo, remarks: order.remarks ?? null, takenBy: order.cashierName,
  warnAfterMin: station?.warnAfterMin ?? 5, lateAfterMin: station?.lateAfterMin ?? 10,
});

/** Station ids a kitchen worker is limited to, or null when not limited. */
async function ownStations(auth) {
  if (!hasPermission(auth.permissions, P.KITCHEN_PREPARE)) return null;
  const rows = await prisma.kitchenStationStaff.findMany({ where: { tenantId: auth.tenantId, membershipId: auth.membershipId }, select: { stationId: true } });
  return rows.length ? rows.map((r) => r.stationId) : null;
}

/**
 * Which tickets this person may see. Kitchen staff: their stations. Cashiers: their own orders (the same rule as
 * the order list). Owner and managers: everything in their business.
 */
async function scope(auth, stations) {
  const counterOnly = hasPermission(auth.permissions, P.KITCHEN_SERVE) && !hasPermission(auth.permissions, P.REPORTS_VIEW);
  return {
    tenantId: auth.tenantId,
    ...(stations ? { stationId: { in: stations } } : {}),
    ...(counterOnly ? { order: { cashierId: auth.user.id } } : {}),
  };
}

export async function getBoard(auth) {
  const stations = await ownStations(auth);
  const where = await scope(auth, stations);
  const since = new Date(Date.now() - OPEN_WINDOW_MS);
  const [open, cancelled, served, stationRows] = await Promise.all([
    prisma.kitchenTicket.findMany({ where: { ...where, status: { in: [...OPEN_STATUSES] }, createdAt: { gte: since } }, select, orderBy: { createdAt: 'asc' }, take: 200 }),
    prisma.kitchenTicket.findMany({ where: { ...where, status: STATUS.CANCELLED, cancelSeenAt: null, createdAt: { gte: since } }, select, orderBy: { cancelledAt: 'asc' }, take: 30 }),
    prisma.kitchenTicket.findMany({ where: { ...where, status: STATUS.SERVED, createdAt: { gte: since } }, select, orderBy: { servedAt: 'desc' }, take: RECENT_SERVED }),
    prisma.kitchenStation.findMany({ where: { tenantId: auth.tenantId, ...(stations ? { id: { in: stations } } : {}) }, select: { id: true, name: true, isActive: true }, orderBy: { createdAt: 'asc' } }),
  ]);
  return { now: new Date(), stations: stationRows, tickets: [...open, ...cancelled].map(toTicket), served: served.map(toTicket) };
}

/** One button press. Safe against double taps and two devices: the update only applies from an allowed status. */
export async function actOnTicket(auth, id, action) {
  const from = allowedFrom(action, auth.permissions);
  if (!from.length) throw new HttpError(403, 'You do not have permission to do that.', 'FORBIDDEN');
  const where = { ...(await scope(auth, await ownStations(auth))), id };
  const current = await prisma.kitchenTicket.findFirst({ where, select });
  if (!current) throw new HttpError(404, 'Kitchen order not found.', 'NOT_FOUND');

  const { to, stamp } = ACTIONS[action];
  const alreadyDone = action === 'seen' ? Boolean(current.cancelSeenAt) : current.status === to;
  if (alreadyDone) return toTicket(current); // second tap or second device: nothing to change

  const done = await prisma.kitchenTicket.updateMany({
    where: { id, tenantId: auth.tenantId, status: { in: from }, ...(action === 'seen' ? { cancelSeenAt: null } : {}) },
    data: { status: to, [stamp]: new Date() },
  });
  if (done.count === 0) {
    const latest = await prisma.kitchenTicket.findFirst({ where, select: { status: true } });
    throw new HttpError(409, `This order is now "${STATUS_LABEL[latest?.status] ?? 'changed'}". The screen will update.`, 'CONFLICT');
  }
  await audit({ tenantId: auth.tenantId, userId: auth.user.id, action: `kitchen.ticket_${action}`, entity: 'KitchenTicket', entityId: id, metadata: { orderNo: current.order.dailyNo, station: current.stationName, from: current.status, to } });
  return toTicket(await prisma.kitchenTicket.findFirst({ where, select }));
}
