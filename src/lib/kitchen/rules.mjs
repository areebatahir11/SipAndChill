// Kitchen Display rules: one place for statuses, who may press what, routing and timer colours.
// Plain ESM so the server, the screens and the tests share exactly the same logic.
import { hasPermission, PERMISSIONS as P } from '../permissions/codes.mjs';

export const STATUS = Object.freeze({ NEW: 'NEW', PREPARING: 'PREPARING', READY: 'READY', SERVED: 'SERVED', CANCELLED: 'CANCELLED' });
export const STATUS_LABEL = Object.freeze({ NEW: 'New order', PREPARING: 'Preparing', READY: 'Ready', SERVED: 'Served', CANCELLED: 'Cancelled' });
export const OPEN_STATUSES = Object.freeze([STATUS.NEW, STATUS.PREPARING, STATUS.READY]);

/** An unfinished ticket stays on screen this long (a shop open past midnight must not lose orders), then drops off. */
export const OPEN_WINDOW_MS = 18 * 3600e3;

export const ACTIONS = Object.freeze({
  accept: { to: STATUS.PREPARING, stamp: 'acceptedAt', label: 'Acknowledge & Preparing' },
  ready: { to: STATUS.READY, stamp: 'readyAt', label: 'Ready' },
  serve: { to: STATUS.SERVED, stamp: 'servedAt', label: 'Served' },
  seen: { to: STATUS.CANCELLED, stamp: 'cancelSeenAt', label: 'OK, seen' },
});

/**
 * The statuses an action may start from, for the person holding `held`. Empty = this person may never do it.
 *   Kitchen Staff (prepare): New -> Preparing -> Ready -> Served, and confirm cancellations.
 *   Cashier (serve): may close any open ticket as Served, so a forgotten button never leaves an order stuck.
 *   Owner / Manager: view only.
 */
export function allowedFrom(action, held) {
  const prepare = hasPermission(held, P.KITCHEN_PREPARE);
  const serve = hasPermission(held, P.KITCHEN_SERVE);
  if (action === 'accept') return prepare ? [STATUS.NEW] : [];
  if (action === 'ready') return prepare ? [STATUS.PREPARING] : [];
  if (action === 'serve') return serve ? [...OPEN_STATUSES] : prepare ? [STATUS.READY] : [];
  if (action === 'seen') return prepare ? [STATUS.CANCELLED] : [];
  return [];
}

/** The buttons to show on one ticket. */
export function actionsFor(ticket, held) {
  return Object.keys(ACTIONS).filter((a) => allowedFrom(a, held).includes(ticket.status) && !(a === 'seen' && ticket.cancelSeenAt));
}

/** Which station makes a menu item: its category's rule first, then its main category's. null = made at the counter. */
export function stationFor({ categoryId, mainCategoryId }, routes) {
  const rule = (categoryId && routes.find((r) => r.categoryId === categoryId))
    || (mainCategoryId && routes.find((r) => r.mainCategoryId === mainCategoryId));
  return rule ? { id: rule.stationId, name: rule.stationName } : null;
}

/** Splits an order into one ticket per station. lines: [{ name, details, quantity, categoryId, mainCategoryId }]. */
export function buildTickets(lines, routes) {
  if (!routes.length) return [];
  const byStation = new Map();
  for (const line of lines) {
    const station = stationFor(line, routes);
    if (!station) continue;
    if (!byStation.has(station.id)) byStation.set(station.id, { stationId: station.id, stationName: station.name, items: [] });
    byStation.get(station.id).items.push({ name: line.name, details: line.details || null, quantity: line.quantity });
  }
  const total = lines.reduce((n, l) => n + l.quantity, 0);
  return [...byStation.values()].map((t) => ({ ...t, otherItems: total - t.items.reduce((n, i) => n + i.quantity, 0) }));
}

/** 'ok' | 'warn' | 'late' for the ticket timer. */
export function ageLevel(createdAt, now, { warnAfterMin = 5, lateAfterMin = 10 } = {}) {
  const min = (now - new Date(createdAt).getTime()) / 60000;
  return min >= lateAfterMin ? 'late' : min >= warnAfterMin ? 'warn' : 'ok';
}

/** "0:42", "12:05", "1:02:09" */
export function ageText(createdAt, now) {
  const s = Math.max(Math.floor((now - new Date(createdAt).getTime()) / 1000), 0);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), two = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

/** What should keep ringing on a kitchen screen: orders nobody acknowledged, and cancellations nobody confirmed. */
export function alarmFor(tickets) {
  if (tickets.some((t) => t.status === STATUS.CANCELLED && !t.cancelSeenAt)) return 'cancel';
  return tickets.some((t) => t.status === STATUS.NEW) ? 'new' : null;
}
