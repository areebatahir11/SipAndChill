import { prisma } from '@/lib/db/prisma';
import { HttpError } from '@/lib/http';
import { resolveRange, businessDay, localDateString, BUSINESS_TZ } from '@/lib/orders/dates.mjs';
import { buildSheets } from '@/lib/export/sheets.mjs';
import { buildWorkbook } from '@/lib/export/xlsx.mjs';
import { audit } from '@/modules/auth/audit';

// Owner's data copy (Excel). READ-ONLY: this module never writes business data.
// Tenant isolation: every query below filters by `tenantId` that comes from the signed-in session (auth.tenantId),
// never from the request. Related names (category, supplier, staff) are looked up in tenant-scoped maps, never via joins.

const PAGE = 2000;                 // rows per database round trip, so one export never holds a connection or memory for long
export const ROW_LIMIT = 150_000;  // transactional rows (orders + items + payments + expenses + stock movements) per file

const num = (d) => (d === null || d === undefined ? null : Number(d));

/** Reads every row in small pages (cursor on id). Stops with a friendly error if the shared row budget is exceeded. */
async function readAll(model, args, budget) {
  const rows = [];
  let cursor;
  for (;;) {
    const page = await model.findMany({ ...args, take: PAGE, orderBy: { id: 'asc' }, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) });
    rows.push(...page);
    if (budget) {
      budget.used += page.length;
      if (budget.used > ROW_LIMIT) throw new HttpError(400, 'This period has too many records for one file. Please choose a shorter period, for example one month.', 'EXPORT_TOO_LARGE');
    }
    if (page.length < PAGE) return rows;
    cursor = page[page.length - 1].id;
  }
}

const byCreated = (a, b) => a.createdAt - b.createdAt;

export async function buildOwnerWorkbook(auth, { range: preset, from, to }, now = new Date()) {
  const tenantId = auth.tenantId; // from the verified membership; the request body cannot change it
  let range;
  try { range = resolveRange(preset, { from, to: to || from }, now); } catch (e) { if (e instanceof RangeError) throw new HttpError(400, e.message, 'VALIDATION'); throw e; }
  const fromDay = businessDay(range.start);                       // business days are stored as UTC-midnight DATE values
  const toDay = businessDay(new Date(range.end.getTime() - 1));   // inclusive last day
  const inRange = { gte: fromDay, lte: toDay };
  const budget = { used: 0 };

  // ---- small, current-state tables (not limited by date) ----
  const [settings, suppliers, categories, mainCategories, expenseCategories, memberships] = await Promise.all([
    prisma.tenantSettings.findUnique({ where: { tenantId }, select: { phone: true, address: true } }),
    prisma.supplier.findMany({ where: { tenantId }, orderBy: { name: 'asc' }, select: { id: true, name: true, phone: true, email: true, address: true, notes: true, isActive: true } }),
    prisma.category.findMany({ where: { tenantId }, orderBy: { name: 'asc' }, select: { id: true, name: true, mainCategoryId: true, isActive: true } }),
    prisma.mainCategory.findMany({ where: { tenantId }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: { id: true, name: true, isActive: true } }),
    prisma.expenseCategory.findMany({ where: { tenantId }, select: { id: true, name: true } }),
    prisma.membership.findMany({ where: { tenantId }, select: { userId: true, user: { select: { name: true } } } }), // names only: no e-mail, no password data
  ]);
  const supplierName = new Map(suppliers.map((s) => [s.id, s.name]));
  const expenseCategoryName = new Map(expenseCategories.map((c) => [c.id, c.name]));
  const staffName = new Map(memberships.map((m) => [m.userId, m.user.name]));

  const products = await readAll(prisma.product, { where: { tenantId }, select: { id: true, name: true, description: true, price: true, isActive: true, categoryId: true, createdAt: true } });
  const ingredientsRaw = await readAll(prisma.ingredient, { where: { tenantId }, select: { id: true, name: true, kind: true, unit: true, stock: true, minStock: true, costPerUnit: true, expiryDate: true, supplierId: true, isActive: true } });
  const recipeRaw = await readAll(prisma.recipeItem, { where: { tenantId }, select: { id: true, productId: true, ingredientId: true, quantity: true } });

  // ---- period tables ----
  const ordersRaw = await readAll(prisma.order, { where: { tenantId, businessDate: inRange }, select: { id: true, orderNo: true, businessDate: true, dailyNo: true, status: true, paymentStatus: true, subtotal: true, discount: true, discountLabel: true, remarks: true, total: true, amountPaid: true, cashierName: true, cancelledAt: true, cancelReason: true, createdAt: true } }, budget);
  const itemsRaw = await readAll(prisma.orderItem, { where: { tenantId, order: { tenantId, businessDate: inRange } }, select: { id: true, orderId: true, name: true, unitPrice: true, quantity: true, lineTotal: true } }, budget);
  const paymentsRaw = await readAll(prisma.payment, { where: { tenantId, order: { tenantId, businessDate: inRange } }, select: { id: true, orderId: true, method: true, reference: true, amountReceived: true, amountApplied: true, changeReturned: true, createdAt: true } }, budget);
  const expensesRaw = await readAll(prisma.expense, { where: { tenantId, businessDate: inRange }, select: { id: true, businessDate: true, amount: true, method: true, source: true, note: true, categoryId: true, supplierId: true, createdById: true, voidedAt: true, voidReason: true, createdAt: true } }, budget);
  const movementsRaw = await readAll(prisma.stockMovement, { where: { tenantId, createdAt: { gte: range.start, lt: range.end } }, select: { id: true, ingredientId: true, type: true, quantity: true, unitCost: true, note: true, userId: true, createdAt: true } }, budget);

  const ingredientById = new Map(ingredientsRaw.map((g) => [g.id, g]));
  const productName = new Map(products.map((p) => [p.id, p.name]));

  const data = {
    orders: ordersRaw.map((o) => ({ ...o, subtotal: num(o.subtotal), discount: num(o.discount), total: num(o.total), amountPaid: num(o.amountPaid) })).sort(byCreated),
    items: itemsRaw.map((i) => ({ ...i, unitPrice: num(i.unitPrice), lineTotal: num(i.lineTotal) })),
    payments: paymentsRaw.map((p) => ({ ...p, amountReceived: num(p.amountReceived), amountApplied: num(p.amountApplied), changeReturned: num(p.changeReturned) })),
    expenses: expensesRaw.map((e) => ({ ...e, amount: num(e.amount), categoryName: expenseCategoryName.get(e.categoryId) ?? '', supplierName: supplierName.get(e.supplierId) ?? '', createdByName: staffName.get(e.createdById) ?? '' }))
      .sort((a, b) => a.businessDate - b.businessDate || a.createdAt - b.createdAt),
    products: products.map((p) => ({ ...p, price: num(p.price) })).sort((a, b) => a.name.localeCompare(b.name)),
    categories, mainCategories, suppliers,
    ingredients: ingredientsRaw.map((g) => ({ ...g, stock: num(g.stock), minStock: num(g.minStock), costPerUnit: num(g.costPerUnit), supplierName: supplierName.get(g.supplierId) ?? '' })).sort((a, b) => a.name.localeCompare(b.name)),
    movements: movementsRaw.map((m) => ({ ...m, quantity: num(m.quantity), unitCost: num(m.unitCost), ingredientName: ingredientById.get(m.ingredientId)?.name ?? '', unit: ingredientById.get(m.ingredientId)?.unit ?? '', userName: staffName.get(m.userId) ?? '' })).sort(byCreated),
    recipes: recipeRaw.map((r) => ({ productName: productName.get(r.productId) ?? '', ingredientName: ingredientById.get(r.ingredientId)?.name ?? '', unit: ingredientById.get(r.ingredientId)?.unit ?? '', quantity: num(r.quantity) }))
      .filter((r) => r.productName && r.ingredientName).sort((a, b) => a.productName.localeCompare(b.productName) || a.ingredientName.localeCompare(b.ingredientName)),
  };

  const label = range.preset === 'custom' ? `${localDateString(range.start)} to ${localDateString(new Date(range.end.getTime() - 1))}` : `${range.label} (${localDateString(range.start)} to ${localDateString(new Date(range.end.getTime() - 1))})`;
  const generatedAt = new Date(now.getTime() + BUSINESS_TZ.offsetMin * 60000).toISOString().slice(0, 16).replace('T', ' ');
  const sheets = buildSheets({
    business: { name: auth.tenant.name, currency: auth.tenant.currency, phone: settings?.phone, address: settings?.address },
    generatedAt: `${generatedAt} (Pakistan time)`, range: { label }, data, offsetMin: BUSINESS_TZ.offsetMin,
  });
  const buffer = buildWorkbook({ sheets, offsetMin: BUSINESS_TZ.offsetMin, creator: 'Cafe SaaS' });

  const counts = { orders: data.orders.length, items: data.items.length, payments: data.payments.length, expenses: data.expenses.length, movements: data.movements.length };
  await audit({ tenantId, userId: auth.user.id, action: 'export.business_data', entity: 'Export', metadata: { range: range.preset, from: localDateString(range.start), to: localDateString(new Date(range.end.getTime() - 1)), bytes: buffer.length, ...counts } });

  return { buffer, fileName: exportFileName(auth.tenant.name, now), counts };
}

/** "Sip & Chill" -> "Sip_Chill_Backup_2026-12-18.xlsx" (letters, digits, "_" and "-" only, so it is safe in headers and on every OS). */
export function exportFileName(businessName, now = new Date()) {
  const safe = String(businessName ?? '').normalize('NFKD').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'Cafe';
  return `${safe}_Backup_${localDateString(now)}.xlsx`;
}
