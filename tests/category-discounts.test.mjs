import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dateRangeProblem, dayCount, discountStatus, fullLabel, percentProblem, percentText, priceLines, rangesOverlap, rateFor,
  salePriceMinorH, toPercentH, unitDiscountMinorH,
} from '../src/lib/promotions/category-discounts.mjs';
import { activePromotion, orderDiscountMinor } from '../src/lib/promotions/promotions.mjs';
import { calcOrder } from '../src/lib/money.mjs';

const pk = (s) => new Date(`${s}+05:00`); // Karachi local time -> instant
const d = (over) => ({ id: 'd1', categoryId: 'burgers', percentH: 1000, startDate: '2026-12-10', endDate: '2026-12-12', label: '10% OFF Burgers', ...over });

test('percentages are exact integers in hundredths', () => {
  assert.equal(toPercentH('10'), 1000);
  assert.equal(toPercentH('12.5'), 1250);
  assert.equal(toPercentH(7.25), 725);
  for (const bad of ['', 'abc', '-5', '10.123', '1e2', '1,5']) assert.throws(() => toPercentH(bad), RangeError, bad);
  assert.equal(percentText(1250), '12.5');
  assert.equal(percentText(1000), '10');
  assert.equal(percentText(5), '0.05');
});
test('percentage limits: more than 0, at most 90', () => {
  assert.equal(percentProblem(1), null);
  assert.equal(percentProblem(9000), null);
  assert.match(percentProblem(0), /more than 0/);
  assert.match(percentProblem(9001), /90%/);
});
test('date range rules', () => {
  assert.equal(dateRangeProblem('2026-12-10', '2026-12-10'), null);
  assert.match(dateRangeProblem('2026-12-10', '2026-12-09'), /before/);
  assert.match(dateRangeProblem('2026-01-01', '2027-01-02'), /366/);
  assert.equal(dateRangeProblem('2026-01-01', '2026-12-31'), null);
  assert.equal(dayCount('2026-12-10', '2026-12-12'), 3);
});
test('overlap is inclusive on both ends', () => {
  assert.equal(rangesOverlap({ startDate: '2026-12-01', endDate: '2026-12-05' }, { startDate: '2026-12-05', endDate: '2026-12-09' }), true);
  assert.equal(rangesOverlap({ startDate: '2026-12-01', endDate: '2026-12-04' }, { startDate: '2026-12-05', endDate: '2026-12-09' }), false);
});
test('status: paused / upcoming / running / ended, by the Karachi calendar day', () => {
  const base = { isActive: true, startDate: '2026-12-10', endDate: '2026-12-12' };
  assert.equal(discountStatus(base, pk('2026-12-09T23:59:59')), 'UPCOMING');
  assert.equal(discountStatus(base, pk('2026-12-10T00:00:00')), 'RUNNING');
  assert.equal(discountStatus(base, pk('2026-12-12T23:59:59')), 'RUNNING');
  assert.equal(discountStatus(base, pk('2026-12-13T00:00:00')), 'ENDED');
  assert.equal(discountStatus({ ...base, isActive: false }, pk('2026-12-11T12:00:00')), 'PAUSED');
});
test('unit discount: integer paisa, half-up rounding, same as the whole-percent promotion', () => {
  assert.equal(unitDiscountMinorH(100000, 1000), 10000);
  assert.equal(unitDiscountMinorH(35000, 1250), 4375); // 12.5% of Rs 350
  assert.equal(unitDiscountMinorH(1005, 2000), 201);
  assert.equal(unitDiscountMinorH(1003, 2000), 201); // 200.6 -> 201
  assert.equal(unitDiscountMinorH(1002, 2000), 200); // 200.4 -> 200
  assert.equal(salePriceMinorH(99, 0), 99);
  assert.equal(unitDiscountMinorH(0, 1000), 0);
});
test('a category discount only applies on its dates (both days inclusive, Karachi time)', () => {
  const opt = (now) => ({ discounts: [d()], now });
  assert.equal(rateFor('burgers', opt(pk('2026-12-09T23:59:59'))), null);
  assert.equal(rateFor('burgers', opt(pk('2026-12-10T00:00:00')))?.percentH, 1000);
  assert.equal(rateFor('burgers', opt(pk('2026-12-12T23:59:59')))?.percentH, 1000);
  assert.equal(rateFor('burgers', opt(pk('2026-12-13T00:00:00'))), null);
});
test('a category discount never touches another category', () => {
  assert.equal(rateFor('drinks', { discounts: [d()], now: pk('2026-12-11T12:00:00') }), null);
  assert.equal(rateFor(null, { discounts: [d()], now: pk('2026-12-11T12:00:00') }), null);
});
test('the biggest percentage wins and offers are never stacked', () => {
  const now = pk('2026-12-11T12:00:00');
  const discounts = [d({ id: 'a', percentH: 1000 }), d({ id: 'b', percentH: 1500, label: '15% OFF Burgers' })];
  assert.equal(rateFor('burgers', { discounts, now }).percentH, 1500);
  // menu-wide promotion 20% beats a 15% category offer; on a tie the promotion keeps it
  const promo = { percent: 20, short: '20% OFF' };
  assert.equal(rateFor('burgers', { promo, discounts, now }).source, 'PROMOTION');
  assert.equal(rateFor('burgers', { promo: { percent: 15, short: '15% OFF' }, discounts, now }).source, 'PROMOTION');
  assert.equal(rateFor('burgers', { promo: { percent: 5, short: '5% OFF' }, discounts, now }).source, 'CATEGORY');
});
test('order discount: per unit, per category, label lists each offer once', () => {
  const now = pk('2026-12-11T12:00:00');
  const discounts = [d(), d({ id: 'e', categoryId: 'drinks', percentH: 2000, label: '20% OFF Drinks' })];
  const lines = [
    { unitPriceMinor: 35000, quantity: 2, categoryId: 'burgers' },
    { unitPriceMinor: 15050, quantity: 3, categoryId: 'drinks' },
    { unitPriceMinor: 20000, quantity: 1, categoryId: 'desserts' }, // no offer
    { unitPriceMinor: 10000, quantity: 1, categoryId: 'burgers' },
  ];
  const r = priceLines(lines, { discounts, now });
  assert.equal(r.discountMinor, 2 * 3500 + 3 * 3010 + 0 + 1000);
  assert.equal(r.label, '10% OFF Burgers + 20% OFF Drinks');
  const o = calcOrder(lines, r.discountMinor);
  assert.equal(o.totalMinor, o.subtotalMinor - r.discountMinor);
});
test('nothing applies -> zero and no label', () => {
  const r = priceLines([{ unitPriceMinor: 5000, quantity: 2, categoryId: 'x' }], { discounts: [d()], now: pk('2026-12-11T12:00:00') });
  assert.deepEqual(r, { discountMinor: 0, label: null });
});
test('menu-wide promotion alone prices exactly like the old calculation', () => {
  const now = pk('2026-11-07T12:00:00');
  const promo = activePromotion(now);
  const lines = [{ unitPriceMinor: 35000, quantity: 2, categoryId: 'a' }, { unitPriceMinor: 15050, quantity: 3, categoryId: null }, { unitPriceMinor: 1003, quantity: 4, categoryId: 'b' }];
  const r = priceLines(lines, { promo, now });
  assert.equal(r.discountMinor, orderDiscountMinor(lines, promo.percent));
  assert.equal(r.label, '20% OFF');
});
test('discount is never more than the subtotal, even at the 90% maximum', () => {
  const lines = [{ unitPriceMinor: 1, quantity: 1, categoryId: 'burgers' }, { unitPriceMinor: 3, quantity: 7, categoryId: 'burgers' }];
  const r = priceLines(lines, { discounts: [d({ percentH: 9000 })], now: pk('2026-12-11T12:00:00') });
  assert.doesNotThrow(() => calcOrder(lines, r.discountMinor));
});
test('receipt label never contains the " + " separator inside a category name, and stays short', () => {
  assert.equal(fullLabel(1250, ' Tea + Coffee '), '12.5% OFF Tea & Coffee');
  const now = pk('2026-12-11T12:00:00');
  const many = Array.from({ length: 6 }, (_, i) => d({ id: `x${i}`, categoryId: `c${i}`, percentH: 1000 + i, label: fullLabel(1000 + i, `Category number ${i}`) }));
  const r = priceLines(many.map((x) => ({ unitPriceMinor: 10000, quantity: 1, categoryId: x.categoryId })), { discounts: many, now });
  assert.equal(r.label, 'Menu offers');
});

test('target ALL covers every item, even one with no category', () => {
  const now = pk('2026-12-11T12:00:00');
  const all = d({ id: 'all', categoryId: null, mainCategoryId: null, percentH: 500, label: '5% OFF' });
  assert.equal(rateFor({ categoryId: 'burgers', mainCategoryId: 'cafe' }, { discounts: [all], now }).percentH, 500);
  assert.equal(rateFor({ categoryId: null, mainCategoryId: null }, { discounts: [all], now }).percentH, 500);
  assert.equal(rateFor('anything', { discounts: [all], now }).percentH, 500);
});
test('target MAIN covers only the categories under that main category', () => {
  const now = pk('2026-12-11T12:00:00');
  const cafe = d({ id: 'cafe', categoryId: null, mainCategoryId: 'cafe', percentH: 1500, label: '15% OFF Cafe' });
  assert.equal(rateFor({ categoryId: 'tea', mainCategoryId: 'cafe' }, { discounts: [cafe], now }).percentH, 1500);
  assert.equal(rateFor({ categoryId: 'karahi', mainCategoryId: 'desi' }, { discounts: [cafe], now }), null);
  assert.equal(rateFor({ categoryId: 'loose', mainCategoryId: null }, { discounts: [cafe], now }), null);
});
test('whole-menu, main-category and category offers together: the biggest per item wins, never added', () => {
  const now = pk('2026-12-11T12:00:00');
  const discounts = [
    d({ id: 'a', categoryId: null, mainCategoryId: null, percentH: 500, label: '5% OFF' }),
    d({ id: 'b', categoryId: null, mainCategoryId: 'cafe', percentH: 1000, label: '10% OFF Cafe' }),
    d({ id: 'c', categoryId: 'tea', mainCategoryId: null, percentH: 2000, label: '20% OFF Tea' }),
  ];
  const lines = [
    { unitPriceMinor: 10000, quantity: 1, categoryId: 'tea', mainCategoryId: 'cafe' },    // 20%
    { unitPriceMinor: 10000, quantity: 1, categoryId: 'coffee', mainCategoryId: 'cafe' }, // 10%
    { unitPriceMinor: 10000, quantity: 1, categoryId: 'karahi', mainCategoryId: 'desi' }, // 5%
  ];
  const r = priceLines(lines, { discounts, now });
  assert.equal(r.discountMinor, 2000 + 1000 + 500);
  assert.equal(r.label, '20% OFF Tea + 10% OFF Cafe + 5% OFF');
});

// ---------------------------------------------------------------------------
// Tenant isolation: one client's discounts must never reach another client. These scan the source (like the menu-import tests),
// so a future query that forgets tenantId fails here instead of leaking in production.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('every categoryDiscount query is limited by tenantId (and delete/update match the tenant too)', () => {
  for (const file of ['src/modules/menu/discounts.js', 'src/modules/menu/category-discounts.js']) {
    const src = read(file);
    const calls = src.match(/\.categoryDiscount\.(findMany|findFirst|findUnique|update|updateMany|delete|deleteMany|create|count)\([^]*?\n?\s*\)[;,)]?/g) ?? [];
    assert.ok(calls.length > 0, file);
    for (const c of calls) assert.match(c, /tenantId/, `${file}: query without tenantId -> ${c.slice(0, 90)}`);
    assert.doesNotMatch(src, /\.categoryDiscount\.findUnique\(/); // findUnique by id alone could cross tenants
    assert.doesNotMatch(src, /\$(query|execute)Raw/);
  }
});
test('the tenant comes from the signed-in session, never from the request', () => {
  const svc = read('src/modules/menu/discounts.js');
  assert.match(svc, /const tenantId = auth\.tenantId/);
  assert.doesNotMatch(read('src/lib/validation/discounts.js'), /tenantId/); // the browser cannot even send one
  for (const f of ['src/app/api/discounts/route.js', 'src/app/api/discounts/[id]/route.js']) {
    const r = read(f);
    assert.match(r, /requireApi\(request, P\.PRODUCTS_MANAGE\)/); // owner / manager only; cashiers and stock staff cannot
    assert.doesNotMatch(r, /params\.tenantId|searchParams|tenantId/);
  }
  assert.match(read('src/app/(dashboard)/discounts/page.js'), /requirePage\(P\.PRODUCTS_MANAGE\)/);
  assert.match(read('src/app/(dashboard)/discounts/page.js'), /loadDiscountsPage\(auth\.tenantId\)/);
});
test('a category or main category of another business is refused by the database, not just by code', () => {
  const svc = read('src/modules/menu/discounts.js');
  assert.match(svc, /e\?\.code === 'P2003'/); // composite foreign key violation -> clear 400
  assert.match(svc, /BAD_TARGET/);
  const sql = read('prisma/migrations/20261203150000_category_discounts/migration.sql');
  assert.match(sql, /UNIQUE INDEX "Category_id_tenantId_key" ON "Category"\("id", "tenantId"\)/);
  assert.match(sql, /FOREIGN KEY \("categoryId", "tenantId"\) REFERENCES "Category"\("id", "tenantId"\)/);
  assert.match(sql, /percentH" BETWEEN 1 AND 9000/);
  assert.match(sql, /"endDate" >= "startDate"/);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
  const sql2 = read('prisma/migrations/20261203170000_discount_targets/migration.sql');
  assert.match(sql2, /FOREIGN KEY \("mainCategoryId", "tenantId"\) REFERENCES "MainCategory"\("id", "tenantId"\)/);
  assert.match(sql2, /"categoryId" IS NULL OR "mainCategoryId" IS NULL/);
  assert.match(read('prisma/schema.prisma'), /fields: \[categoryId, tenantId\], references: \[id, tenantId\]/);
});
test('discounts live on the business side only: owner/manager nav entry, no platform route', async () => {
  const { existsSync } = await import('node:fs');
  assert.equal(existsSync(new URL('../src/app/api/platform/clients/[id]/discounts', import.meta.url)), false);
  const { ROUTE_ACCESS, PERMISSIONS, ROLE_DEFAULTS, ROLE_CODES, hasPermission } = await import('../src/lib/permissions/codes.mjs');
  const route = ROUTE_ACCESS.find((r) => r.href === '/discounts');
  assert.ok(route);
  const can = (role) => hasPermission(ROLE_DEFAULTS[role].permissions, route.any);
  assert.equal(can(ROLE_CODES.OWNER), true);
  assert.equal(can(ROLE_CODES.MANAGER), true);
  assert.equal(can(ROLE_CODES.CASHIER), false);
  assert.equal(can(ROLE_CODES.INVENTORY_STAFF), false);
  assert.deepEqual(route.any, [PERMISSIONS.PRODUCTS_MANAGE]);
});
test('speed: no sequential lookups on the hot paths', () => {
  const orders = read('src/modules/orders/service.js');
  // Offers are loaded together with the duplicate-order check, outside the transaction (queries inside one run one after another).
  assert.match(orders, /Promise\.all\(\[\s*prisma\.order\.findUnique[^]*?loadCategoryDiscounts\(prisma, auth\.tenantId, \{ now: priceNow \}\)/);
  assert.doesNotMatch(orders, /loadCategoryDiscounts\(tx/);
  assert.match(orders, /loadCategoryDiscounts\(prisma, tenantId, \{ includeUpcoming: true \}\)/); // POS list: inside its existing Promise.all
  const svc = read('src/modules/menu/discounts.js');
  assert.match(svc, /Promise\.all\(\[\s*prisma\.category\.findMany/); // the page: one parallel round trip
  assert.doesNotMatch(svc, /\$transaction/); // no BEGIN/COMMIT round trips for a rare, harmless race
  assert.match(svc, /after\(\(\) => audit\(entry\)\)/); // audit row is written after the response
});
