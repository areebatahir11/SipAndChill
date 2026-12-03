import { prisma } from '@/lib/db/prisma';
import { HttpError } from '@/lib/http';
import { isUniqueViolation } from '@/lib/db/errors';
import { audit } from '@/modules/auth/audit';
import { nameKey } from '@/lib/menu/import/parse-menu.mjs';

const DUPLICATE = new HttpError(409, 'A main category with this name already exists.', 'DUPLICATE');
export const MAX_MAIN_CATEGORIES = 12;
const log = (auth, action, id, metadata) =>
  audit({ tenantId: auth.tenantId, userId: auth.user.id, action, entity: 'MainCategory', entityId: id, metadata });

const include = { categories: { select: { id: true, name: true, _count: { select: { products: true } } }, orderBy: { name: 'asc' } } };
const orderBy = [{ sortOrder: 'asc' }, { createdAt: 'asc' }];

const toMainCategory = ({ categories, ...m }) => ({
  id: m.id,
  name: m.name,
  icon: m.icon,
  sortOrder: m.sortOrder,
  isActive: m.isActive,
  categories: categories.map((c) => ({ id: c.id, name: c.name })),
  productCount: categories.reduce((n, c) => n + c._count.products, 0),
});

export async function listMainCategories(tenantId) {
  return (await prisma.mainCategory.findMany({ where: { tenantId }, include, orderBy })).map(toMainCategory);
}

async function findMainCategory(tenantId, id, db = prisma) {
  const m = await db.mainCategory.findFirst({ where: { id, tenantId }, include });
  if (!m) throw new HttpError(404, 'Main category not found.', 'NOT_FOUND');
  return m;
}

/** "Cafe", "cafe " and "CAFE" are the same main category to a person (and to the menu import), so only one may exist. */
async function assertNameFree(db, tenantId, name, ownId = null) {
  const rows = await db.mainCategory.findMany({ where: { tenantId }, select: { id: true, name: true } });
  if (rows.some((r) => r.id !== ownId && nameKey(r.name) === nameKey(name))) throw DUPLICATE;
}

/** A category may only be placed under a main category of the same business. */
export async function assertMainCategory(tenantId, mainCategoryId) {
  if (!mainCategoryId) return;
  const m = await prisma.mainCategory.findFirst({ where: { id: mainCategoryId, tenantId }, select: { id: true } });
  if (!m) throw new HttpError(400, 'Unknown main category.', 'BAD_MAIN_CATEGORY');
}

/**
 * Makes `categoryIds` the exact list of categories under one main category: listed ones move in (from wherever they
 * were), unlisted ones that were here become unassigned. Every query carries tenantId.
 */
async function assignCategories(tx, tenantId, mainCategoryId, categoryIds) {
  const ids = [...new Set(categoryIds)];
  const found = ids.length ? await tx.category.count({ where: { tenantId, id: { in: ids } } }) : 0;
  if (found !== ids.length) throw new HttpError(400, 'One of the categories does not exist any more. Reload the page.', 'BAD_CATEGORY');
  await tx.category.updateMany({ where: { tenantId, mainCategoryId, id: { notIn: ids } }, data: { mainCategoryId: null } });
  if (ids.length) await tx.category.updateMany({ where: { tenantId, id: { in: ids } }, data: { mainCategoryId } });
}

export async function createMainCategory(auth, { categoryIds, ...data }) {
  const { tenantId } = auth;
  try {
    const row = await prisma.$transaction(async (tx) => {
      const { _count, _max } = await tx.mainCategory.aggregate({ where: { tenantId }, _count: { _all: true }, _max: { sortOrder: true } });
      if (_count._all >= MAX_MAIN_CATEGORIES) throw new HttpError(400, `You can have at most ${MAX_MAIN_CATEGORIES} main categories.`, 'LIMIT');
      await assertNameFree(tx, tenantId, data.name);
      const m = await tx.mainCategory.create({ data: { ...data, tenantId, sortOrder: (_max.sortOrder ?? 0) + 1 } });
      if (categoryIds) await assignCategories(tx, tenantId, m.id, categoryIds);
      return findMainCategory(tenantId, m.id, tx);
    });
    await log(auth, 'main_category.created', row.id, { name: row.name, categories: row.categories.map((c) => c.name) });
    return toMainCategory(row);
  } catch (e) {
    if (isUniqueViolation(e)) throw DUPLICATE;
    throw e;
  }
}

export async function updateMainCategory(auth, id, { categoryIds, ...data }) {
  const { tenantId } = auth;
  try {
    const row = await prisma.$transaction(async (tx) => {
      await findMainCategory(tenantId, id, tx);
      if (data.name !== undefined) await assertNameFree(tx, tenantId, data.name, id);
      if (Object.keys(data).length) await tx.mainCategory.update({ where: { id }, data });
      if (categoryIds) await assignCategories(tx, tenantId, id, categoryIds);
      return findMainCategory(tenantId, id, tx);
    });
    await log(auth, 'main_category.updated', id, { ...data, ...(categoryIds ? { categories: row.categories.map((c) => c.name) } : {}) });
    return toMainCategory(row);
  } catch (e) {
    if (isUniqueViolation(e)) throw DUPLICATE;
    throw e;
  }
}

/** Saves the tab order. The list must name every main category of this business exactly once. */
export async function reorderMainCategories(auth, ids) {
  const { tenantId } = auth;
  await prisma.$transaction(async (tx) => {
    const rows = await tx.mainCategory.findMany({ where: { tenantId }, select: { id: true } });
    const mine = new Set(rows.map((r) => r.id));
    if (ids.length !== mine.size || new Set(ids).size !== ids.length || !ids.every((id) => mine.has(id))) {
      throw new HttpError(409, 'The list changed. Reload the page and try again.', 'CONFLICT');
    }
    for (const [i, id] of ids.entries()) await tx.mainCategory.updateMany({ where: { id, tenantId }, data: { sortOrder: i + 1 } });
  });
  await log(auth, 'main_category.reordered', null, { ids });
  return listMainCategories(tenantId);
}

/** Categories and items are kept: the categories simply become unassigned (onDelete: SetNull). */
export async function deleteMainCategory(auth, id) {
  const m = await findMainCategory(auth.tenantId, id);
  const { count } = await prisma.mainCategory.deleteMany({ where: { id, tenantId: auth.tenantId } });
  if (count === 0) throw new HttpError(404, 'Main category not found.', 'NOT_FOUND');
  await log(auth, 'main_category.deleted', id, { name: m.name, categories: m.categories.map((c) => c.name) });
}
