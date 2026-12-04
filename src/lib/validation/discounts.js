import { z } from 'zod';
import { optionalText } from './common';
import { dateRangeProblem, percentProblem, toPercentH } from '@/lib/promotions/category-discounts.mjs';

// Business-owner discounts: a percentage off the whole menu, one main category, or one category, between two dates.

const toUtcDate = (v) => new Date(`${v}T00:00:00.000Z`);
const isRealDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && toUtcDate(v).toISOString().slice(0, 10) === v;
const requiredDay = z.string().trim().refine(isRealDate, 'Enter a valid date.').transform(toUtcDate);

const percentField = z
  .union([z.string(), z.number()])
  .transform((v, ctx) => {
    try { return toPercentH(typeof v === 'string' ? v.trim() : v); } catch {
      ctx.addIssue({ code: 'custom', message: 'Enter the discount as a percentage, for example 10 or 12.5 (at most 2 decimals).' });
      return z.NEVER;
    }
  })
  .refine((h) => !percentProblem(h), (h) => ({ message: percentProblem(h) ?? 'Invalid discount.' }));

/** Inclusive date range rules (dates arrive as UTC-midnight Dates); the service re-checks them against the saved row. */
const rangeOk = (v) => !(v.startDate && v.endDate) || !dateRangeProblem(v.startDate.toISOString().slice(0, 10), v.endDate.toISOString().slice(0, 10));
const rangeMessage = { message: 'The end date is before the start date, or the offer runs for more than a year.', path: ['endDate'] };

export const createDiscountSchema = z
  .object({
    targetType: z.enum(['ALL', 'MAIN', 'CATEGORY'], { errorMap: () => ({ message: 'Choose what the discount applies to.' }) }),
    targetId: z.string().trim().min(1).max(64).optional().nullable(), // main category or category id; not used for ALL
    percent: percentField,
    startDate: requiredDay,
    endDate: requiredDay,
    note: optionalText(80),
  })
  .refine((v) => v.targetType === 'ALL' || Boolean(v.targetId), { message: 'Choose a category.', path: ['targetId'] })
  .refine(rangeOk, rangeMessage);

export const updateDiscountSchema = z
  .object({
    percent: percentField.optional(),
    startDate: requiredDay.optional(),
    endDate: requiredDay.optional(),
    isActive: z.boolean().optional(),
    note: optionalText(80),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update.')
  .refine(rangeOk, rangeMessage);
