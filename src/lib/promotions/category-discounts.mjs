// Category discounts: "X% off every item of this category, from date A to date B", set per business by PearlSolutions.
// Pure ESM, shared by the order service (the real price), the POS screen (the preview) and the tests.
//
// Rules, identical everywhere:
//  - Dates are BUSINESS days (Pakistan time, UTC+5), both days inclusive: the offer starts at 00:00 on its first day and ends
//    at midnight after its last day (same window maths as the menu-wide promotions in promotions.mjs).
//  - Per item: the biggest percentage that applies to it wins. A category discount and the menu-wide promotion are never stacked.
//  - Percentages are integers in hundredths of a percent (10% = 1000, 12.5% = 1250), so no floating point is involved.
//  - The discount is worked out per UNIT and then multiplied by the quantity, so the price shown on the menu x quantity is exactly what is charged.

import { localDateString } from '../orders/dates.mjs';
import { isRunning, withWindow } from './promotions.mjs';

export const MAX_CATEGORY_DISCOUNT_PERCENT = 90;
export const MAX_CATEGORY_DISCOUNT_PERCENT_H = MAX_CATEGORY_DISCOUNT_PERCENT * 100;
export const MAX_DISCOUNT_DAYS = 366; // one offer may run at most a year

const DAY = 864e5;
const PERCENT_RE = /^\d{1,3}(\.\d{1,2})?$/;

/** "10" | 12.5 -> 1000 | 1250. Throws on anything that is not a plain percentage with at most 2 decimals. */
export function toPercentH(value) {
  const s = typeof value === 'number' ? String(value) : String(value ?? '').trim();
  if (!PERCENT_RE.test(s)) throw new RangeError(`Invalid percentage: ${value}`);
  const [whole, frac = ''] = s.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

/** 1250 -> "12.5", 1000 -> "10". */
export function percentText(percentH) {
  const whole = Math.floor(percentH / 100);
  const frac = String(percentH % 100).padStart(2, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : String(whole);
}

/** Returns an error message for an unusable percentage, or null when it is fine. */
export function percentProblem(percentH) {
  if (!Number.isSafeInteger(percentH) || percentH <= 0) return 'Discount must be more than 0%.';
  if (percentH > MAX_CATEGORY_DISCOUNT_PERCENT_H) return `Discount cannot be more than ${MAX_CATEGORY_DISCOUNT_PERCENT}%.`;
  return null;
}

/** Number of days an offer runs, both ends inclusive ("2026-12-01".."2026-12-01" = 1). */
export const dayCount = (startDate, endDate) => Math.round((Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / DAY) + 1;

/** Returns an error message for an unusable date range ('YYYY-MM-DD' strings), or null when it is fine. */
export function dateRangeProblem(startDate, endDate) {
  if (endDate < startDate) return 'The end date is before the start date.';
  if (dayCount(startDate, endDate) > MAX_DISCOUNT_DAYS) return `A discount can run for at most ${MAX_DISCOUNT_DAYS} days.`;
  return null;
}

/** Do two inclusive date ranges share at least one day? */
export const rangesOverlap = (a, b) => a.startDate <= b.endDate && b.startDate <= a.endDate;

/** Where a discount stands today: PAUSED | UPCOMING | RUNNING | ENDED. `d` = { isActive, startDate, endDate } with 'YYYY-MM-DD' dates. */
export function discountStatus(d, now = new Date()) {
  if (!d.isActive) return 'PAUSED';
  const today = localDateString(now);
  if (d.endDate < today) return 'ENDED';
  if (d.startDate > today) return 'UPCOMING';
  return 'RUNNING';
}

/** Short text for badges and receipts, e.g. "10% OFF". */
export const shortLabel = (percentH) => `${percentText(percentH)}% OFF`;

/** Longer text saved on the order so a reprinted receipt reads the same, e.g. "10% OFF Burgers". Never contains " + " (that separates several offers). */
export const fullLabel = (percentH, categoryName) => `${shortLabel(percentH)} ${String(categoryName ?? '').replace(/\s*\+\s*/g, ' & ').trim()}`.trim();

/** Discount on ONE unit, in paisa: percentH of the price, rounded half-up to the nearest paisa. BigInt keeps big prices exact. */
export function unitDiscountMinorH(priceMinor, percentH) {
  if (!percentH || priceMinor <= 0) return 0;
  return Number((BigInt(priceMinor) * BigInt(percentH) + 5000n) / 10000n);
}

/** Price of one unit after the discount, in paisa. */
export const salePriceMinorH = (priceMinor, percentH) => priceMinor - unitDiscountMinorH(priceMinor, percentH);

/**
 * Does a discount cover this item? A discount targets ONE of: a single category (categoryId), a whole main category
 * (mainCategoryId, e.g. "Cafe"), or the whole menu (neither set). t = { categoryId, mainCategoryId } of the item.
 */
export function appliesTo(d, t) {
  if (d.categoryId) return d.categoryId === (t.categoryId ?? null);
  if (d.mainCategoryId) return d.mainCategoryId === (t.mainCategoryId ?? null);
  return true;
}

/** Which kind of target a discount has: 'CATEGORY' | 'MAIN' | 'ALL'. */
export const targetType = (d) => (d.categoryId ? 'CATEGORY' : d.mainCategoryId ? 'MAIN' : 'ALL');

/**
 * The discount that applies to ONE item right now: { percentH, short, label, source } or null.
 *   promo     the menu-wide promotion that is running now (from activePromotion) or null
 *   discounts [{ id, categoryId, mainCategoryId, percentH, startDate, endDate, label }] (any state: only the ones running at `now` count)
 * The biggest percentage wins; on a tie the menu-wide promotion wins (it was there first). Never stacked.
 */
export function rateFor(target, { promo = null, discounts = [], now = new Date() } = {}) {
  const t = target && typeof target === 'object' ? target : { categoryId: target ?? null };
  let best = promo ? { percentH: promo.percent * 100, short: promo.short, label: promo.short, source: 'PROMOTION' } : null;
  for (const d of discounts) {
    if (!appliesTo(d, t) || !isRunning(withWindow(d), now)) continue;
    if (!best || d.percentH > best.percentH) best = { percentH: d.percentH, short: shortLabel(d.percentH), label: d.label ?? shortLabel(d.percentH), source: 'CATEGORY', id: d.id };
  }
  return best;
}

/**
 * Discount for a whole order. lines: [{ unitPriceMinor, quantity, categoryId, mainCategoryId }].
 * Returns { discountMinor, label } where label is what is printed on the receipt ("10% OFF Burgers", or several joined by " + "), null when nothing applied.
 */
export function priceLines(lines, { promo = null, discounts = [], now = new Date() } = {}) {
  let discountMinor = 0;
  const labels = [];
  for (const l of lines) {
    const rate = rateFor(l, { promo, discounts, now });
    if (!rate) continue;
    const off = unitDiscountMinorH(l.unitPriceMinor, rate.percentH) * l.quantity;
    if (off <= 0) continue;
    discountMinor += off;
    if (!labels.includes(rate.label)) labels.push(rate.label);
  }
  const joined = labels.join(' + ');
  return { discountMinor, label: labels.length === 0 ? null : joined.length > 80 ? 'Menu offers' : joined };
}
