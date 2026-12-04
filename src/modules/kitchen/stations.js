// Kitchen setup: stations, what each one cooks, and who works there. Owner and managers only (see the API routes).
import { prisma } from '@/lib/db/prisma';
import { HttpError } from '@/lib/http';
import { isUniqueViolation } from '@/lib/db/errors';
import { audit } from '@/modules/auth/audit';
import { nameKey } from '@/lib/menu/import/parse-menu.mjs';
import { PERMISSIONS as P } from '@/lib/permissions/codes.mjs';
import { OPEN_STATUSES, OPEN_WINDOW_MS } from '@/lib/kitchen/rules.mjs';

export const MAX_STATIONS = 12;
const DUPLICATE = new HttpError(409, 'A kitchen station with this name already exists.', 'DUPLICATE');
const log = (auth, action, id, metadata) => audit({ tenantId: auth.tenantId, userId: auth.user.id, action, entity: 'KitchenStation', entityId: id, metadata });

const include = { routes: { select: { mainCategoryId: true, categoryId: true } } };
const toStation = ({ routes, ...s }) => ({
  id: s.id, name: s.name, isActive: s.isActive, warnAfterMin: s.warnAfterMin, lateAfterMin: s.lateAfterMin,
  mainCategoryIds: routes.map((r) => r.mainCategoryId).filter(Boolean),
  categoryIds: routes.map((r) => r.categoryId).filter(Boolean),
});

/** Everything the setup screen needs, in one call. */
export async function getSetup(tenantId) {
  const [stations, mainCategories, categories, staff] = await Promise.all([
    prisma.kitchenStation.findMany({ where: { tenantId }, include, orderBy: { createdAt: 'asc' } }),
    prisma.mainCategory.findMany({ where: { tenantId }, select: { id: true, name: true, icon: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
    prisma.category.findMany({ where: { tenantId }, select: { id: true, name: true, mainCategoryId: true }, orderBy: { name: 'asc' } }),
    prisma.membership.findMany({
      where: { tenantId, isActive: true, role: { permissions: { some: { permission: { code: P.KITCHEN_PREPARE } } } } },
      select: { userId: true, user: { select: { name: true } }, kitchenStations: { select: { stationId: true } } },
      orderBy: { createdAt: 'asc' },
    }),
  ]);
  return {
    stations: stations.map(toStation), mainCategories, categories,
    staff: staff.map((m) => ({ userId: m.userId, name: m.user.name, stationIds: m.kitchenStations.map((k) => k.stationId) })),
  };
}

async function findStation(db, tenantId, id) {
  const s = await db.kitchenStation.findFirst({ where: { id, tenantId }, include });
  if (!s) throw new HttpError(404, 'Kitchen station not found.', 'NOT_FOUND');
  return s;
}

async function assertNameFree(db, tenantId, name, ownId = null) {
  const rows = await db.kitchenStation.findMany({ where: { tenantId }, select: { id: true, name: true } });
  if (rows.some((r) => r.id !== ownId && nameKey(r.name) === nameKey(name))) throw DUPLICATE;
}

function assertMinutes(warn, late) {
  if (late <= warn) throw new HttpError(400, 'The red timer must be later than the amber timer.', 'BAD_TIMER');
}

/** Replaces what a station cooks. A section already on another station moves here (one section, one kitchen). */
async function setRoutes(tx, tenantId, stationId, { mainCategoryIds, categoryIds }) {
  for (const [key, model, ids] of [['mainCategoryId', 'mainCategory', mainCategoryIds], ['categoryId', 'category', categoryIds]]) {
    if (!ids) continue;
    const wanted = [...new Set(ids)];
    const found = wanted.length ? await tx[model].count({ where: { tenantId, id: { in: wanted } } }) : 0;
    if (found !== wanted.length) throw new HttpError(400, 'The menu changed. Reload the page and try again.', 'BAD_SECTION');
    await tx.kitchenRoute.deleteMany({ where: { tenantId, OR: [{ stationId, [key]: { not: null } }, { [key]: { in: wanted } }] } });
    if (wanted.length) await tx.kitchenRoute.createMany({ data: wanted.map((id) => ({ tenantId, stationId, [key]: id })) });
  }
}

export async function createStation(auth, { mainCategoryIds, categoryIds, ...data }) {
  const { tenantId } = auth;
  assertMinutes(data.warnAfterMin, data.lateAfterMin);
  try {
    const row = await prisma.$transaction(async (tx) => {
      if ((await tx.kitchenStation.count({ where: { tenantId } })) >= MAX_STATIONS) throw new HttpError(400, `You can have at most ${MAX_STATIONS} kitchen stations.`, 'LIMIT');
      await assertNameFree(tx, tenantId, data.name);
      const s = await tx.kitchenStation.create({ data: { ...data, tenantId } });
      await setRoutes(tx, tenantId, s.id, { mainCategoryIds, categoryIds });
      return findStation(tx, tenantId, s.id);
    });
    await log(auth, 'kitchen.station_created', row.id, { name: row.name });
    return toStation(row);
  } catch (e) {
    if (isUniqueViolation(e)) throw DUPLICATE;
    throw e;
  }
}

export async function updateStation(auth, id, { mainCategoryIds, categoryIds, ...data }) {
  const { tenantId } = auth;
  try {
    const row = await prisma.$transaction(async (tx) => {
      const before = await findStation(tx, tenantId, id);
      assertMinutes(data.warnAfterMin ?? before.warnAfterMin, data.lateAfterMin ?? before.lateAfterMin);
      if (data.name !== undefined) await assertNameFree(tx, tenantId, data.name, id);
      if (Object.keys(data).length) await tx.kitchenStation.update({ where: { id }, data });
      await setRoutes(tx, tenantId, id, { mainCategoryIds, categoryIds });
      return findStation(tx, tenantId, id);
    });
    await log(auth, 'kitchen.station_updated', id, { ...data, mainCategoryIds, categoryIds });
    return toStation(row);
  } catch (e) {
    if (isUniqueViolation(e)) throw DUPLICATE;
    throw e;
  }
}

/** Refused while orders are still waiting there. Old tickets are kept with the station's name. */
export async function deleteStation(auth, id) {
  const { tenantId } = auth;
  const name = await prisma.$transaction(async (tx) => {
    const s = await findStation(tx, tenantId, id);
    const waiting = await tx.kitchenTicket.count({ where: { tenantId, stationId: id, status: { in: [...OPEN_STATUSES] }, createdAt: { gte: new Date(Date.now() - OPEN_WINDOW_MS) } } });
    if (waiting) throw new HttpError(409, `${waiting} order${waiting === 1 ? ' is' : 's are'} still open at this station. Finish them first, or switch the station off.`, 'STATION_BUSY');
    await tx.kitchenStation.deleteMany({ where: { id, tenantId } });
    return s.name;
  });
  await log(auth, 'kitchen.station_deleted', id, { name });
}

/** Which stations one kitchen worker sees. An empty list = all stations of this business. */
export async function setStaffStations(auth, userId, stationIds) {
  const { tenantId } = auth;
  const ids = [...new Set(stationIds)];
  await prisma.$transaction(async (tx) => {
    const member = await tx.membership.findFirst({ where: { tenantId, userId, role: { permissions: { some: { permission: { code: P.KITCHEN_PREPARE } } } } }, select: { id: true } });
    if (!member) throw new HttpError(404, 'Kitchen staff member not found.', 'NOT_FOUND');
    const found = ids.length ? await tx.kitchenStation.count({ where: { tenantId, id: { in: ids } } }) : 0;
    if (found !== ids.length) throw new HttpError(400, 'One of the stations does not exist any more. Reload the page.', 'BAD_STATION');
    await tx.kitchenStationStaff.deleteMany({ where: { tenantId, membershipId: member.id } });
    if (ids.length) await tx.kitchenStationStaff.createMany({ data: ids.map((stationId) => ({ tenantId, stationId, membershipId: member.id })) });
  });
  await audit({ tenantId, userId: auth.user.id, action: 'kitchen.staff_stations', entity: 'User', entityId: userId, metadata: { stationIds: ids } });
}
