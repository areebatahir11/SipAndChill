import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PERMISSIONS as P, PERMISSION_CATALOG, ROLE_CODES as R, ROLE_DEFAULTS, ROUTE_ACCESS, canManageRank, hasPermission, homeFor } from '../src/lib/permissions/codes.mjs';
import { nextDelay, POLL, shouldPause, staleAfterMs } from '../src/lib/kitchen/polling.mjs';
import { actionsFor, ageLevel, ageText, alarmFor, allowedFrom, buildTickets, stationFor } from '../src/lib/kitchen/rules.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const perms = (role) => ROLE_DEFAULTS[role].permissions;
const migration = read('prisma/migrations/20261204120000_kitchen_display/migration.sql');

test('kitchen permissions: staff cook, cashier serves, owner and manager only watch and set up', () => {
  const mine = (role) => perms(role).filter((c) => c.startsWith('kitchen.')).sort();
  assert.deepEqual(mine(R.KITCHEN_STAFF), [P.KITCHEN_PREPARE, P.KITCHEN_VIEW].sort());
  assert.deepEqual(mine(R.CASHIER), [P.KITCHEN_SERVE, P.KITCHEN_VIEW].sort());
  for (const role of [R.OWNER, R.MANAGER]) assert.deepEqual(mine(role), [P.KITCHEN_MANAGE, P.KITCHEN_VIEW].sort(), role);
  assert.deepEqual(mine(R.INVENTORY_STAFF), []);
});

test('kitchen staff see nothing but the kitchen: no money, orders, stock, staff or settings', () => {
  assert.deepEqual([...perms(R.KITCHEN_STAFF)].sort(), [P.KITCHEN_PREPARE, P.KITCHEN_VIEW].sort());
  assert.equal(homeFor(perms(R.KITCHEN_STAFF)), '/kitchen');
  for (const route of ROUTE_ACCESS.filter((r) => r.href !== '/kitchen')) assert.equal(hasPermission(perms(R.KITCHEN_STAFF), route.any), false, route.href);
});

test('owner and manager can create kitchen staff; kitchen staff manage nobody', () => {
  const rank = (r) => ROLE_DEFAULTS[r].rank;
  assert.ok(canManageRank(rank(R.OWNER), rank(R.KITCHEN_STAFF)));
  assert.ok(canManageRank(rank(R.MANAGER), rank(R.KITCHEN_STAFF)));
  assert.ok(!canManageRank(rank(R.CASHIER), rank(R.KITCHEN_STAFF)));
});

test('existing landing pages are unchanged', () => {
  assert.equal(homeFor(perms(R.OWNER)), '/');
  assert.equal(homeFor(perms(R.CASHIER)), '/pos');
  assert.equal(homeFor(perms(R.INVENTORY_STAFF)), '/ingredients');
});

test('buttons: New -> Acknowledge & Preparing -> Ready -> Served for kitchen staff', () => {
  const k = perms(R.KITCHEN_STAFF);
  assert.deepEqual(actionsFor({ status: 'NEW' }, k), ['accept']);
  assert.deepEqual(actionsFor({ status: 'PREPARING' }, k), ['ready']);
  assert.deepEqual(actionsFor({ status: 'READY' }, k), ['serve']);
  assert.deepEqual(actionsFor({ status: 'SERVED' }, k), []);
  assert.deepEqual(actionsFor({ status: 'CANCELLED', cancelSeenAt: null }, k), ['seen']);
  assert.deepEqual(actionsFor({ status: 'CANCELLED', cancelSeenAt: new Date() }, k), []);
});

test('cashier may only serve (from any open status); owner, manager and inventory staff press nothing', () => {
  for (const status of ['NEW', 'PREPARING', 'READY']) assert.deepEqual(actionsFor({ status }, perms(R.CASHIER)), ['serve']);
  assert.deepEqual(allowedFrom('accept', perms(R.CASHIER)), []);
  assert.deepEqual(allowedFrom('ready', perms(R.CASHIER)), []);
  for (const role of [R.OWNER, R.MANAGER, R.INVENTORY_STAFF]) for (const a of ['accept', 'ready', 'serve', 'seen']) assert.deepEqual(allowedFrom(a, perms(role)), [], `${role} ${a}`);
  assert.deepEqual(allowedFrom('delete', perms(R.KITCHEN_STAFF)), []);
});

const routes = [
  { stationId: 'grill', stationName: 'Grill', mainCategoryId: 'fast', categoryId: null },
  { stationId: 'fry', stationName: 'Fry', mainCategoryId: null, categoryId: 'fries' },
];

test('routing: category rule beats main category; unrouted items stay at the counter', () => {
  assert.equal(stationFor({ categoryId: 'burgers', mainCategoryId: 'fast' }, routes).id, 'grill');
  assert.equal(stationFor({ categoryId: 'fries', mainCategoryId: 'fast' }, routes).id, 'fry');
  assert.equal(stationFor({ categoryId: 'shakes', mainCategoryId: 'cafe' }, routes), null);
  assert.equal(stationFor({ categoryId: null, mainCategoryId: null }, routes), null);
});

test('one order is split per station and each ticket knows how much is made elsewhere', () => {
  const tickets = buildTickets([
    { name: 'Burger', quantity: 2, categoryId: 'burgers', mainCategoryId: 'fast' },
    { name: 'Fries', quantity: 1, categoryId: 'fries', mainCategoryId: 'fast' },
    { name: 'Shake', quantity: 3, categoryId: 'shakes', mainCategoryId: 'cafe' },
  ], routes);
  assert.deepEqual(tickets.map((t) => [t.stationId, t.items.map((i) => i.name), t.otherItems]), [['grill', ['Burger'], 4], ['fry', ['Fries'], 5]]);
  assert.deepEqual(buildTickets([{ name: 'Shake', quantity: 1, categoryId: 'shakes', mainCategoryId: 'cafe' }], routes), []);
  assert.deepEqual(buildTickets([{ name: 'Burger', quantity: 1, categoryId: 'burgers', mainCategoryId: 'fast' }], []), []);
});

test('timer colours, timer text and what keeps ringing', () => {
  const t0 = Date.parse('2026-12-04T10:00:00Z');
  const at = (min) => ageLevel(new Date(t0), t0 + min * 60000, { warnAfterMin: 5, lateAfterMin: 10 });
  assert.deepEqual([at(0), at(4.9), at(5), at(10)], ['ok', 'ok', 'warn', 'late']);
  assert.equal(ageText(new Date(t0), t0 + 42000), '0:42');
  assert.equal(ageText(new Date(t0), t0 + 3729000), '1:02:09');
  assert.equal(ageText(new Date(t0), t0 - 5000), '0:00');
  assert.equal(alarmFor([{ status: 'PREPARING' }]), null);
  assert.equal(alarmFor([{ status: 'NEW' }]), 'new');
  assert.equal(alarmFor([{ status: 'NEW' }, { status: 'CANCELLED', cancelSeenAt: null }]), 'cancel');
});

test('the migration only adds, locks the new tables, and grants exactly what the code says', () => {
  const sql = migration.replace(/--.*$/gm, '');
  assert.ok(!/\bDROP\b|\bTRUNCATE\b|\bDELETE FROM\b|\bUPDATE "|ALTER COLUMN|RENAME/i.test(sql));
  for (const [, table] of sql.matchAll(/ALTER TABLE "(\w+)"/g)) assert.ok(table.startsWith('Kitchen'), table);
  for (const [, table] of sql.matchAll(/CREATE TABLE "(\w+)"/g)) assert.ok(sql.includes(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`), table);
  const granted = [...sql.matchAll(/\('(\w+)', '(kitchen\.\w+)'\)/g)].map(([, r, p]) => `${r} ${p}`).sort();
  const expected = Object.entries(ROLE_DEFAULTS).flatMap(([r, d]) => d.permissions.filter((c) => c.startsWith('kitchen.')).map((p) => `${r} ${p}`)).sort();
  assert.deepEqual(granted, expected);
  for (const p of PERMISSION_CATALOG.filter((x) => x.code.startsWith('kitchen.'))) assert.ok(sql.includes(`'${p.code}', '${p.module}', '${p.description}'`), p.code);
  const role = ROLE_DEFAULTS[R.KITCHEN_STAFF];
  assert.ok(sql.includes(`'KITCHEN_STAFF', '${role.name}', '${role.description}', ${role.rank}`));
});

test('every kitchen API route is guarded, and no service takes the tenant from the request', () => {
  const dir = new URL('../src/app/api/kitchen/', import.meta.url);
  const files = readdirSync(dir, { recursive: true }).filter((f) => String(f).endsWith('route.js'));
  assert.equal(files.length, 5);
  for (const f of files) {
    const src = read(`src/app/api/kitchen/${String(f).replace(/\\/g, '/')}`);
    const handlers = (src.match(/handle\(async/g) ?? []).length;
    assert.equal((src.match(/await requireApi\(request, /g) ?? []).length, handlers, String(f));
    assert.ok(!/tenantId/.test(src.replace(/auth\.tenantId/g, '')), String(f));
  }
});

test('kitchen board never selects money', () => {
  const src = read('src/modules/kitchen/service.js');
  assert.ok(!/\b(total|subtotal|discount|amountPaid|unitPrice|lineTotal|payments|price)\s*:\s*true/.test(src));
});

test('the order flow creates and cancels tickets inside its own transactions', () => {
  const src = read('src/modules/orders/service.js');
  assert.ok(src.indexOf('await createKitchenTickets(tx,') < src.indexOf('}, TX);'));
  assert.ok(src.includes('await cancelKitchenTickets(tx, auth.tenantId, id)'));
});

const numbersMigration = read('prisma/migrations/20261204180000_kitchen_station_numbers/migration.sql');

test('station numbers: additive migration that only touches KitchenTicket and is unique per station per day', () => {
  const sql = numbersMigration.replace(/--.*$/gm, '');
  assert.ok(!/\bDROP\b|\bTRUNCATE\b|\bDELETE FROM\b|ALTER COLUMN|RENAME/i.test(sql));
  for (const [, table] of sql.matchAll(/ALTER TABLE "(\w+)"/g)) assert.equal(table, 'KitchenTicket');
  assert.ok(/ADD COLUMN "businessDate" DATE;/.test(sql) && /ADD COLUMN "stationNo" INTEGER;/.test(sql)); // nullable: old code keeps working
  assert.ok(sql.includes('CREATE UNIQUE INDEX "KitchenTicket_stationId_businessDate_stationNo_key" ON "KitchenTicket"("stationId", "businessDate", "stationNo")'));
  assert.ok(!/"Order"\s+SET|UPDATE "Order"/.test(sql)); // the order's own number is never rewritten
  const schema = read('prisma/schema.prisma');
  assert.ok(schema.includes('@@unique([stationId, businessDate, stationNo])'));
});

test('station numbers: each ticket gets its own station count, the order number stays the receipt number', () => {
  const routing = read('src/modules/kitchen/routing.js');
  assert.ok(/kitchenTicket\.aggregate\(\{ where: \{ tenantId: auth\.tenantId, stationId: ticket\.stationId, businessDate: order\.businessDate \}/.test(routing));
  assert.ok(routing.includes('stationNo, businessDate: order.businessDate'));
  const service = read('src/modules/kitchen/service.js');
  assert.ok(service.includes('stationNo: true'));
  assert.ok(service.includes('orderNo: order.dailyNo')); // unchanged: the whole-order number on the receipt
});

test('polling: fast while orders are open, slower when the board is empty, fast again after a failure', () => {
  for (const [name, p] of Object.entries(POLL)) {
    assert.ok(p.idleMs >= p.busyMs, name);
    assert.equal(nextDelay(p, { hasOpen: true }), p.busyMs, name);
    assert.equal(nextDelay(p, { hasOpen: false }), p.idleMs, name);
    assert.equal(nextDelay(p, { hasOpen: false, failing: true }), p.busyMs, name); // a dropped connection heals at the fast pace
  }
  // The pace a cook sees must never be slower than the old fixed 4 s while there is work, and a new order is noticed within 8 s.
  assert.equal(POLL.cook.busyMs, 4000);
  assert.ok(POLL.cook.idleMs <= 8000);
});

test('polling: a screen pauses itself only when nothing is open AND nobody touched it for a long time', () => {
  const p = POLL.cook;
  assert.equal(shouldPause(p, { hasOpen: false, idleForMs: p.pauseAfterMs - 1 }), false);
  assert.equal(shouldPause(p, { hasOpen: false, idleForMs: p.pauseAfterMs }), true);
  assert.equal(shouldPause(p, { hasOpen: true, idleForMs: p.pauseAfterMs * 10 }), false); // never while an order is open
  assert.equal(shouldPause(POLL.counter, { hasOpen: false, idleForMs: 1e12 }), false); // the counter strip never stops (it refreshes when an order is placed)
  assert.ok(POLL.cook.pauseAfterMs >= 3 * 3600e3); // a quiet afternoon must not stop a kitchen screen
});

test('polling: the "Not connected" bar cannot fire falsely at the slower pace', () => {
  for (const p of Object.values(POLL)) {
    assert.equal(staleAfterMs(p, { hasOpen: true }), 15000);
    assert.ok(staleAfterMs(p, { hasOpen: false }) > p.idleMs * 2);
  }
});

test('polling: screens use the shared profiles and the hook never polls on a fixed timer', () => {
  assert.ok(read('src/features/kitchen/KitchenBoard.js').includes('POLL.cook') && read('src/features/kitchen/KitchenBoard.js').includes('POLL.viewer'));
  assert.ok(read('src/features/kitchen/CounterKitchenStatus.js').includes('POLL.counter'));
  const hook = read('src/features/kitchen/useBoard.js');
  assert.ok(!/setInterval/.test(hook.split('export function useNow')[0])); // only the 1 s display clock uses an interval; polling is timed from each answer
  assert.ok(hook.includes('nextDelay(') && hook.includes('shouldPause('));
});
