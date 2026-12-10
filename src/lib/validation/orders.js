import { z } from 'zod';
import { toMinor } from '@/lib/money.mjs';
import { parseBusinessDay } from '@/lib/orders/dates.mjs';
import { PAYMENT_METHODS } from '@/lib/payments.mjs';
import { MAX_MANUAL_DISCOUNT, MAX_MANUAL_DISCOUNT_MINOR, MAX_MANUAL_DISCOUNT_PERCENT, MAX_MANUAL_DISCOUNT_PERCENT_H, toPercentH } from '@/lib/promotions/manual-discount.mjs';

/** Money from a form/JSON: string or number, max 2 decimals, never negative. Output is integer paisa. */
const money = (label) =>
  z.union([z.string(), z.number()]).transform((v, ctx) => {
    try { return toMinor(v === '' ? 0 : v); } catch {
      ctx.addIssue({ code: 'custom', message: `${label} must be a valid amount (at most 2 decimals).` });
      return z.NEVER;
    }
  });

/** One row of "how the customer paid". The rules between rows (no change on online, IDs, totals) live in settlePayments(). */
const paymentRow = z.object({
  method: z.enum(PAYMENT_METHODS, { errorMap: () => ({ message: 'Choose how the customer paid.' }) }),
  amount: money('Amount').refine((v) => v > 0, 'Enter an amount above zero.'),
  reference: z.string().trim().max(60).optional().nullable(),
}).transform((r) => ({ method: r.method, amountMinor: r.amount, reference: r.reference || null }));
const paymentList = z.array(paymentRow).max(PAYMENT_METHODS.length, 'Too many payment lines.');

/** Discount percentage from a form/JSON: string or number, max 2 decimals, never negative, within the shop limit. Output: hundredths of a percent. */
const percentField = () => z.union([z.string(), z.number()]).transform((v, ctx) => {
  try { return toPercentH(v === '' ? 0 : v); } catch {
    ctx.addIssue({ code: 'custom', message: 'Discount percentage must be a valid number (at most 2 decimals).' });
    return z.NEVER;
  }
}).refine((v) => v <= MAX_MANUAL_DISCOUNT_PERCENT_H, `Discount cannot be more than ${MAX_MANUAL_DISCOUNT_PERCENT}%.`).default('0');

export const createOrderSchema = z.object({
  clientRequestId: z.string().trim().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/, 'Invalid request id.'),
  items: z.array(z.object({
    productId: z.string().trim().min(1).max(40),
    quantity: z.coerce.number({ invalid_type_error: 'Quantity must be a number.' }).int('Quantity must be a whole number.').min(1, 'Quantity must be at least 1.').max(999),
  })).min(1, 'Add at least one item.').max(60, 'Too many different items in one order.'),
  payments: paymentList.optional(),
  amountReceived: money('Amount received').default('0'), // older screens still send one cash amount: it becomes one cash payment
  // Special discount in rupees (optional). Never negative (money() rejects a minus sign); the bill-based limit is checked by createOrder.
  discount: money('Discount').refine((v) => v <= MAX_MANUAL_DISCOUNT_MINOR, `Discount cannot be more than Rs ${MAX_MANUAL_DISCOUNT}.`).default('0'),
  // Special discount as a PERCENTAGE (optional, e.g. "10"). The server works out the amount from the real bill. When given, it is used instead of `discount`.
  discountPercent: percentField(),
}).transform(({ amountReceived, payments, discount, discountPercent, ...rest }) => ({
  ...rest,
  manualDiscountMinor: discount,
  manualDiscountPercentH: discountPercent,
  payments: payments ?? (amountReceived > 0 ? [{ method: 'CASH', amountMinor: amountReceived, reference: null }] : []),
}));

export const paymentSchema = z.object({
  payments: paymentList.optional(),
  amountReceived: money('Amount received').default('0'),
  // Optional special discount added with this payment: a percentage OR an amount in rupees. The server checks it against the real order.
  discountPercent: percentField(),
  discountAmount: money('Discount').default('0'),
}).transform(({ amountReceived, payments, discountPercent, discountAmount, ...rest }) => ({
  ...rest,
  manualDiscountPercentH: discountPercent,
  manualDiscountMinor: discountAmount,
  payments: payments ?? (amountReceived > 0 ? [{ method: 'CASH', amountMinor: amountReceived, reference: null }] : []),
  // No money is fine only when a discount clears the whole balance: addPayment() checks that.
})).refine((v) => v.payments.length > 0 || v.manualDiscountPercentH > 0 || v.manualDiscountMinor > 0, { message: 'Enter the amount received.', path: ['payments'] });

/** Remarks on an order: trimmed, at most 300 characters. Blank clears them (stored as null). */
export const MAX_REMARKS = 300;
export const remarksSchema = z.object({
  remarks: z.string({ invalid_type_error: 'Remarks must be text.' }).trim().max(MAX_REMARKS, `Remarks can be at most ${MAX_REMARKS} characters.`).transform((v) => v || null),
});

export const cancelOrderSchema = z.object({
  reason: z.string().trim().min(3, 'Please give a short reason.').max(200),
  restock: z.boolean().default(false),
});

export const listOrdersSchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  filter: z.enum(['all', 'paid', 'partial', 'unpaid', 'cancelled', 'print']).default('all'),
  q: z.string().trim().max(10).regex(/^\d*$/, 'Search by order number.').default(''),
  // Optional: show one business day only (YYYY-MM-DD). Empty = all days.
  date: z.string().trim().default('').refine((v) => v === '' || parseBusinessDay(v) !== null, 'Pick a valid date.'),
});

/** What the print code reports about a print attempt. Nothing else can be sent: no totals, no payments. */
export const printEventSchema = z.object({
  event: z.enum(['sent', 'opened', 'confirmed', 'failed']),
});
