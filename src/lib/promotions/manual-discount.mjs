// Special (hand-typed) discount for a regular customer. Pure ESM: the POS screen, the API validation and the order service
// all use these same rules, so the counter can never show a discount the server would refuse.
//
// The cashier types the rupees to take off the bill (e.g. 100). It is stored in the order's existing `discount` column
// (together with any menu promotion), so totals, payments, receipts and reports need no change and the order is never "partially paid" by mistake.

import { toMinor } from '../money.mjs';

/** Largest special discount on ONE order, in rupees. Change this single number to raise or lower the limit everywhere. */
export const MAX_MANUAL_DISCOUNT = 999;
export const MAX_MANUAL_DISCOUNT_MINOR = MAX_MANUAL_DISCOUNT * 100;

/** The customer always pays at least this much (Rs 1), so a bill is never reduced to zero by mistake. */
export const MIN_PAYABLE_MINOR = 100;

export const MANUAL_DISCOUNT_LABEL = 'Special';

/**
 * Checks a discount in paisa against what the customer would otherwise owe (bill after any menu promotion).
 * Returns an error message, or null when it is fine. 0 means "no special discount" and is always fine.
 */
export function manualDiscountProblem(discountMinor, payableMinor) {
  if (!Number.isSafeInteger(discountMinor) || discountMinor < 0) return 'Discount cannot be negative.';
  if (discountMinor === 0) return null;
  if (discountMinor > MAX_MANUAL_DISCOUNT_MINOR) return `Discount cannot be more than Rs ${MAX_MANUAL_DISCOUNT}.`;
  if (discountMinor > payableMinor - MIN_PAYABLE_MINOR) return 'Discount is too high for this bill. The customer must still pay at least Rs 1.';
  return null;
}

/** What the cashier typed -> { minor, error }. Blank means no discount. Letters, minus signs and 3+ decimals are errors. */
export function parseManualDiscount(text, payableMinor) {
  const s = String(text ?? '').trim();
  if (s === '') return { minor: 0, error: '' };
  let minor;
  try { minor = toMinor(s); } catch { return { minor: 0, error: 'Enter a plain amount, for example 100.' }; }
  const error = manualDiscountProblem(minor, payableMinor);
  return { minor: error ? 0 : minor, error: error ?? '' };
}

/**
 * Label saved on the order (and printed): "Special", or "20% OFF + Special" when a menu promotion is also running.
 * For a percentage discount pass manualLabel (e.g. "Special 10%") so the percentage is kept on the record.
 */
export const combinedDiscountLabel = (promoShort, hasManual, manualLabel = MANUAL_DISCOUNT_LABEL) => {
  if (!hasManual) return promoShort || null;
  return promoShort ? `${promoShort} + ${manualLabel}` : manualLabel;
};

/** True when the saved order label already carries a special discount (it is always the last part: "Special 10%" or "20% OFF + Special 10%"). */
export const hasSpecialDiscount = (label) => {
  const last = String(label ?? '').split(' + ').pop();
  return last === MANUAL_DISCOUNT_LABEL || last.startsWith(`${MANUAL_DISCOUNT_LABEL} `);
};

// ---------------------------------------------------------------------------
// Percentage special discount. The cashier types a percentage (e.g. 10 or 12.5); the amount taken off is worked out
// from the bill, in integer paisa, the same way on the counter screen and on the server. Everything downstream
// (order.discount column, totals, payments, receipts, reports) still sees an ordinary discount amount.
// A percentage is carried as an integer in hundredths of a percent ("12.5" -> 1250) so no floating point is involved.

/** Largest special discount on ONE order, in percent. Change this single number to raise or lower the limit everywhere. */
export const MAX_MANUAL_DISCOUNT_PERCENT = 50;
export const MAX_MANUAL_DISCOUNT_PERCENT_H = MAX_MANUAL_DISCOUNT_PERCENT * 100;

const PERCENT_RE = /^\d{1,3}(\.\d{1,2})?$/;

/** "10" | 12.5 -> 1000 | 1250 (hundredths of a percent). Throws on anything that is not a plain non-negative percentage with max 2 decimals. */
export function toPercentH(value) {
  const s = typeof value === 'number' ? String(value) : String(value ?? '').trim();
  if (!PERCENT_RE.test(s)) throw new RangeError(`Invalid percentage: ${value}`);
  const [whole, frac = ''] = s.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

/** 1250 -> "12.5", 1000 -> "10". Used in labels and messages. */
export function percentText(percentH) {
  const whole = Math.floor(percentH / 100);
  const frac = String(percentH % 100).padStart(2, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : String(whole);
}

/** Label saved on the order for a percentage discount, e.g. "Special 10%". */
export const percentDiscountLabel = (percentH) => `${MANUAL_DISCOUNT_LABEL} ${percentText(percentH)}%`;

/** Amount (paisa) to take off: percentage of the payable bill, rounded half-up to the nearest paisa. BigInt keeps big bills exact. */
export function percentDiscountMinor(payableMinor, percentH) {
  if (!percentH || payableMinor <= 0) return 0;
  return Number((BigInt(payableMinor) * BigInt(percentH) + 5000n) / 10000n);
}

/**
 * Checks a percentage discount against the bill (bill after any menu promotion). Returns an error message, or null when fine.
 * 0 means "no special discount". The Rs 1 minimum payable rule is the same one the rupee discount uses.
 */
export function percentDiscountProblem(percentH, payableMinor) {
  if (!Number.isSafeInteger(percentH) || percentH < 0) return 'Discount cannot be negative.';
  if (percentH === 0) return null;
  if (percentH > MAX_MANUAL_DISCOUNT_PERCENT_H) return `Discount cannot be more than ${MAX_MANUAL_DISCOUNT_PERCENT}%.`;
  const minor = percentDiscountMinor(payableMinor, percentH);
  if (minor > payableMinor - MIN_PAYABLE_MINOR) return 'Discount is too high for this bill. The customer must still pay at least Rs 1.';
  return null;
}

/** What the cashier typed (a percentage) -> { percentH, minor, error }. Blank means no discount. */
export function parseManualDiscountPercent(text, payableMinor) {
  const s = String(text ?? '').trim();
  if (s === '') return { percentH: 0, minor: 0, error: '' };
  let percentH;
  try { percentH = toPercentH(s); } catch { return { percentH: 0, minor: 0, error: 'Enter a plain percentage, for example 10.' }; }
  const error = percentDiscountProblem(percentH, payableMinor);
  return error ? { percentH: 0, minor: 0, error } : { percentH, minor: percentDiscountMinor(payableMinor, percentH), error: '' };
}

// ---------------------------------------------------------------------------
// Discount given later, on the "Take payment" screen (unpaid AND partially paid orders).

/**
 * The one set of rules for the payment screen and the server.
 *   percentH / amountMinor = what was typed (use one of the two)
 *   totalMinor = the order total now, paidMinor = money already collected
 * Rules: a percentage is of the whole order total; at most MAX_MANUAL_DISCOUNT_PERCENT of that total; never more than
 * what is still outstanding; an order with no money collected yet keeps at least Rs 1 to pay.
 * Returns { minor, error }.
 */
export function laterDiscount({ percentH = 0, amountMinor = 0, totalMinor, paidMinor }) {
  const fail = (error) => ({ minor: 0, error });
  if (![percentH, amountMinor].every((v) => Number.isSafeInteger(v) && v >= 0)) return fail('Discount cannot be negative.');
  if (percentH > 0 && amountMinor > 0) return fail('Give the discount as a percentage or as an amount, not both.');
  if (percentH > MAX_MANUAL_DISCOUNT_PERCENT_H) return fail(`Discount cannot be more than ${MAX_MANUAL_DISCOUNT_PERCENT}%.`);
  const minor = percentH > 0 ? percentDiscountMinor(totalMinor, percentH) : amountMinor;
  if (minor === 0) return { minor: 0, error: '' };
  if (minor > maxLaterDiscountMinor(totalMinor)) return fail(`Discount cannot be more than ${MAX_MANUAL_DISCOUNT_PERCENT}% of the order total.`);
  const outstanding = totalMinor - paidMinor;
  if (minor > outstanding) return fail('Discount cannot be more than the outstanding amount.');
  if (paidMinor === 0 && minor > outstanding - MIN_PAYABLE_MINOR) return fail('The customer must still pay at least Rs 1.');
  return { minor, error: '' };
}

/** The most that can be taken off an order of this size. */
export const maxLaterDiscountMinor = (totalMinor) => percentDiscountMinor(totalMinor, MAX_MANUAL_DISCOUNT_PERCENT_H);
