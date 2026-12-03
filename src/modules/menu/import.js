import { prisma } from '@/lib/db/prisma';
import { HttpError } from '@/lib/http';
import { isUniqueViolation } from '@/lib/db/errors';
import { audit } from '@/modules/auth/audit';
import { MAX_MAIN_CATEGORIES } from '@/modules/menu/main-categories';
import { parseCsv } from '@/lib/menu/import/csv.mjs';
import { readXlsx } from '@/lib/menu/import/xlsx.mjs';
import { nameKey, parseMenuRows } from '@/lib/menu/import/parse-menu.mjs';
import { planMenuImport } from '@/lib/menu/import/plan.mjs';
import { resolveImportTarget } from '@/lib/menu/import/target.mjs';

export const MENU_FILE_MAX_BYTES = 1024 * 1024;
const TX = { maxWait: 5000, timeout: 60000 };
const bad = (message) => new HttpError(400, message, 'VALIDATION');

/** bytes -> rows. The type comes from the file's first bytes, not its name. */
function readRows(bytes) {
  const head = Buffer.from(bytes.subarray(0, 4));
  if (head[0] === 0x50 && head[1] === 0x4b) { // "PK": an .xlsx workbook
    try { return readXlsx(bytes); } catch { throw bad('This Excel file could not be read. Open it in Excel and save it again as .xlsx (or as .csv).'); }
  }
  if (head[0] === 0xd0 && head[1] === 0xcf) throw bad('This is an old Excel (.xls) file. Open it in Excel and use Save As → Excel Workbook (.xlsx) or CSV.');
  return parseCsv(Buffer.from(bytes).toString('utf8'));
}

function parseFile(bytes, options) {
  try { return parseMenuRows(readRows(bytes), options); } catch (e) { throw e instanceof HttpError ? e : bad(e.message); }
}

async function loadExisting(db, tenantId) {
  const [mainCategories, categories, products] = await Promise.all([
    db.mainCategory.findMany({ where: { tenantId }, select: { id: true, name: true, sortOrder: true } }),
    db.category.findMany({ where: { tenantId }, select: { id: true, name: true, mainCategoryId: true } }),
    db.product.findMany({ where: { tenantId }, select: { id: true, name: true, description: true, price: true, categoryId: true, category: { select: { name: true } } } }),
  ]);
  return { mainCategories, categories, products: products.map((p) => ({ id: p.id, name: p.name, description: p.description, price: Number(p.price), categoryId: p.categoryId, categoryName: p.category?.name ?? null })) };
}

/**
 * The client being imported into comes from the page's URL; the page also sends that client's slug, and the two must agree.
 * So a stale or mixed-up page can never write one client's menu into another client: it is refused instead.
 */
async function assertClient(tenantId, expectedSlug) {
  const t = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { slug: true } });
  if (!t) throw new HttpError(404, 'Client not found.', 'NOT_FOUND');
  if (!expectedSlug || t.slug !== expectedSlug) throw new HttpError(409, 'This page and the client do not match, so nothing was imported. Close this window, open the client again and retry.', 'CLIENT_MISMATCH');
}

function assertMainLimit(existing, plan) {
  const total = existing.mainCategories.length + plan.mainCategoriesNew.length;
  if (plan.mainCategoriesNew.length && total > MAX_MAIN_CATEGORIES) throw bad(`This file would make ${total} main categories. At most ${MAX_MAIN_CATEGORIES} are allowed.`);
}

/** Reads the file against this client's current menu and the chosen main category. Used by preview and by apply. */
async function buildPlan(db, tenantId, bytes, choice) {
  const existing = await loadExisting(db, tenantId);
  let target;
  try { target = resolveImportTarget(choice, existing.mainCategories); } catch (e) { throw bad(e.message); }
  const { items, errors } = parseFile(bytes, { mainCategory: target.name });
  const plan = planMenuImport(items, { ...existing, mainCategories: target.mainCategories });
  assertMainLimit(existing, plan);
  return { existing, target, errors, plan };
}

/** Dry run: what would change. Writes nothing. */
export async function previewMenuImport(tenantId, bytes, expectedSlug, choice = {}) {
  await assertClient(tenantId, expectedSlug);
  const { plan, errors, target } = await buildPlan(prisma, tenantId, bytes, choice);
  return { ...plan, target: target.name, errors, counts: { ...plan.counts, problems: errors.length } };
}

/**
 * Applies the file in ONE transaction: all of it or none of it. Refuses a file that has problem rows
 * (fix the sheet and upload again). Adds categories and items, updates price/category of items it matches by name;
 * never deletes or hides anything. The plan is rebuilt inside the transaction from fresh data.
 */
export async function applyMenuImport(admin, tenantId, bytes, expectedSlug, choice = {}) {
  await assertClient(tenantId, expectedSlug);
  const { errors } = await buildPlan(prisma, tenantId, bytes, choice);
  if (errors.length) throw bad(`The file still has ${errors.length} problem row${errors.length === 1 ? '' : 's'}. Fix them and upload it again.`);
  try {
    const result = await prisma.$transaction(async (tx) => {
      const { existing, plan, target } = await buildPlan(tx, tenantId, bytes, choice);
      // New main categories go after the ones the business already has, in the file's order.
      const lastOrder = Math.max(0, ...existing.mainCategories.map((m) => m.sortOrder));
      if (plan.mainCategoriesNew.length) await tx.mainCategory.createMany({ data: plan.mainCategoriesNew.map((name, i) => ({ tenantId, name, sortOrder: lastOrder + i + 1 })) });
      const mainId = new Map((await tx.mainCategory.findMany({ where: { tenantId }, select: { id: true, name: true } })).map((m) => [nameKey(m.name), m.id]));
      const chosen = target.name && target.mainCategories.at(-1);
      if (chosen?.name === target.name) mainId.set(nameKey(chosen.name), chosen.id); // the exact row the admin picked
      const mainIdOf = (name) => (name ? mainId.get(nameKey(name)) ?? null : null);
      if (plan.categoriesNew.length) await tx.category.createMany({ data: plan.categoriesNew.map((name) => ({ tenantId, name, mainCategoryId: mainIdOf(plan.categoryMain[name]) })) });
      for (const m of plan.categoryMoves) await tx.category.updateMany({ where: { id: m.categoryId, tenantId }, data: { mainCategoryId: mainIdOf(m.to) } });
      const catId = new Map((await tx.category.findMany({ where: { tenantId }, select: { id: true, name: true } })).map((c) => [nameKey(c.name), c.id]));
      const categoryOf = (r) => (r.category ? catId.get(nameKey(r.category)) ?? null : null);

      const created = plan.rows.filter((r) => r.status === 'new');
      if (created.length) await tx.product.createMany({ data: created.map((r) => ({ tenantId, name: r.name, price: r.price, description: r.description, categoryId: categoryOf(r) })) });
      const updated = plan.rows.filter((r) => r.status === 'update');
      for (const r of updated) {
        // tenantId in the WHERE as well: even a wrong id could never change another client's item (count 0 -> the whole import rolls back).
        const done = await tx.product.updateMany({ where: { id: r.productId, tenantId }, data: { price: r.price, ...(r.category ? { categoryId: categoryOf(r) } : {}), ...(r.description ? { description: r.description } : {}) } });
        if (done.count !== 1) throw new HttpError(409, 'The menu changed while importing. Please try again.', 'CONFLICT');
      }
      // Kept in the audit log so a wrong import can be traced and undone by hand (capped so the log row stays small).
      const changes = { target: target.name, mainCategoriesAdded: plan.mainCategoriesNew, categoriesMoved: plan.categoryMoves.slice(0, 200).map((m) => ({ name: m.name, from: m.from, to: m.to })), added: created.slice(0, 200).map((r) => r.name), updated: updated.slice(0, 200).map((r) => ({ name: r.name, price: [r.oldPrice, r.price], section: [r.oldCategory, r.category] })) };
      return { created: created.length, updated: updated.length, unchanged: plan.counts.unchanged, categoriesCreated: plan.categoriesNew.length, mainCategoriesCreated: plan.mainCategoriesNew.length, categoriesMoved: plan.categoryMoves.length, changes };
    }, TX);
    const { changes, ...summary } = result;
    await audit({ tenantId, userId: admin.user.id, action: 'menu.imported', entity: 'Tenant', entityId: tenantId, metadata: { clientSlug: expectedSlug, ...summary, ...changes } });
    return summary;
  } catch (e) {
    if (isUniqueViolation(e)) throw new HttpError(409, 'The menu changed while importing. Please try again.', 'CONFLICT');
    throw e;
  }
}
