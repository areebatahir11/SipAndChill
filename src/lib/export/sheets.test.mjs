import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSheets } from './sheets.mjs';

const d = (s) => new Date(`${s}T00:00:00Z`);
const data = () => ({
  orders: [
    { id: 'o1', orderNo: 11, businessDate: d('2026-12-01'), dailyNo: 1, status: 'COMPLETED', paymentStatus: 'PAID', subtotal: 1000, discount: 100, discountLabel: '10% OFF', remarks: '=1+1', total: 900, amountPaid: 900, cashierName: 'Ali', cancelledAt: null, cancelReason: null, createdAt: new Date('2026-12-01T07:00:00Z') },
    { id: 'o2', orderNo: 12, businessDate: d('2026-12-01'), dailyNo: 2, status: 'COMPLETED', paymentStatus: 'PARTIAL', subtotal: 0.1 + 0.2, discount: 0, discountLabel: null, remarks: null, total: 0.3, amountPaid: 0.1, cashierName: 'Ali', cancelledAt: null, cancelReason: null, createdAt: new Date('2026-12-01T08:00:00Z') },
    { id: 'o3', orderNo: 13, businessDate: d('2026-12-01'), dailyNo: 3, status: 'CANCELLED', paymentStatus: 'UNPAID', subtotal: 500, discount: 0, discountLabel: null, remarks: null, total: 500, amountPaid: 0, cashierName: 'Sara', cancelledAt: new Date(), cancelReason: 'wrong order', createdAt: new Date('2026-12-01T09:00:00Z') },
  ],
  items: [{ orderId: 'o1', name: 'Zinger', unitPrice: 500, quantity: 2, lineTotal: 1000 }, { orderId: 'o1', name: 'Cola', unitPrice: 0, quantity: 1, lineTotal: 0 }, { orderId: 'ghost', name: 'NOT MINE', unitPrice: 1, quantity: 1, lineTotal: 1 }],
  payments: [{ orderId: 'o1', method: 'JAZZCASH', reference: 'TX1234', amountReceived: 900, amountApplied: 900, changeReturned: 0, createdAt: new Date('2026-12-01T07:05:00Z') }, { orderId: 'ghost', method: 'CASH', reference: null, amountReceived: 5, amountApplied: 5, changeReturned: 0, createdAt: new Date() }],
  expenses: [
    { businessDate: d('2026-12-02'), categoryName: 'Rent', amount: 1000, method: 'CASH', source: 'MANUAL', note: null, supplierName: '', createdByName: 'Owner', voidedAt: null, voidReason: null },
    { businessDate: d('2026-12-02'), categoryName: 'Rent', amount: 999, method: 'CASH', source: 'MANUAL', note: 'typo', supplierName: '', createdByName: 'Owner', voidedAt: new Date(), voidReason: 'mistake' },
  ],
  products: [{ name: 'Zinger', description: null, price: 500, isActive: true, categoryId: 'c1', createdAt: new Date() }],
  categories: [{ id: 'c1', name: 'Burgers', mainCategoryId: 'm1', isActive: true }], mainCategories: [{ id: 'm1', name: 'Fast Food', isActive: true }, { id: 'm2', name: 'Empty Side', isActive: true }],
  ingredients: [{ name: 'Milk', kind: 'INGREDIENT', unit: 'L', stock: 10.5, minStock: 2, costPerUnit: 180, expiryDate: null, supplierName: 'Dairy Co', isActive: true }],
  movements: [{ createdAt: new Date(), ingredientName: 'Milk', type: 'USAGE', quantity: -1.5, unit: 'L', unitCost: null, note: null, userName: 'Ali' }],
  suppliers: [{ name: 'Dairy Co', phone: '0300', email: 'd@x.com', address: null, notes: null, isActive: true }],
  recipes: [{ productName: 'Zinger', ingredientName: 'Milk', quantity: 0.25, unit: 'L' }],
});
const make = () => buildSheets({ business: { name: 'Test Cafe', currency: 'PKR', phone: '0300', address: 'Main road' }, generatedAt: 'now', range: { label: 'Dec' }, data: data() });
const byName = (sheets, n) => sheets.find((s) => s.name === n);

test('sheet list: Read Me first, then only existing business records', () => {
  assert.deepEqual(make().map((s) => s.name), ['Read Me', 'Orders', 'Order Items', 'Payments', 'Expenses', 'Menu Items', 'Menu Sections', 'Stock Items', 'Stock Movements', 'Suppliers', 'Recipes']);
});

test('no sensitive column can appear: no password, token, hash, session, staff e-mail, billing or internal note', () => {
  const headers = make().flatMap((s) => (s.columns ?? []).map((c) => c.header.toLowerCase()));
  for (const h of headers) assert.ok(!/password|token|hash|session|otp|secret|internal|billing|monthly fee|staff email/.test(h), h);
});

test('every row has exactly as many cells as the sheet has columns', () => {
  for (const s of make().filter((x) => x.columns)) for (const r of s.rows) assert.equal(r.length, s.columns.length, s.name);
});

test('orders: items summarised per order, balance due is exact and zero for cancelled orders', () => {
  const o = byName(make(), 'Orders'); const col = (h) => o.columns.findIndex((c) => c.header === h);
  assert.equal(o.rows[0][col('Items')], '2 x Zinger, 1 x Cola');
  assert.equal(o.rows[1][col('Balance due')], 0.2); // 0.3 - 0.1 with no float drift
  assert.equal(o.rows[2][col('Balance due')], 0);
  assert.equal(o.rows[2][col('Status')], 'Cancelled');
});

test('rows that point to an order outside the data (another cafe or period) are dropped, never shown', () => {
  const sheets = make();
  assert.ok(!JSON.stringify(byName(sheets, 'Order Items').rows).includes('NOT MINE'));
  assert.equal(byName(sheets, 'Payments').rows.length, 1);
});

test('quick figures ignore cancelled orders and voided expenses', () => {
  const lines = make()[0].lines; const v = (label) => lines.find((l) => l[0] === label)[1];
  assert.equal(v('Orders (not cancelled)'), 2);
  assert.equal(v('Cancelled orders'), 1);
  assert.equal(v('Sales (after discounts, not cancelled)'), 900.3);
  assert.equal(v('Discounts given (not cancelled)'), 100);
  assert.equal(v('Expenses (not voided)'), 1000);
});

test('the Read Me says plainly that this is not a full backup', () => {
  const text = make()[0].lines.map((l) => l.join(' ')).join(' ');
  assert.match(text, /NOT a full system backup/);
  assert.match(text, /passwords/);
});

test('stock value is stock x cost in exact paisa; menu sections list empty main sections too', () => {
  const st = byName(make(), 'Stock Items'); assert.equal(st.rows[0][st.columns.findIndex((c) => c.header === 'Stock value')], 1890);
  assert.ok(byName(make(), 'Menu Sections').rows.some((r) => r[0] === 'Empty Side'));
});
