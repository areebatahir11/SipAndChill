import { z } from 'zod';
import { requiredName } from './common';

const ids = z.array(z.string().min(1).max(40)).max(200);
const minutes = z.coerce.number().int('Use whole minutes.').min(1, 'At least 1 minute.').max(240, 'At most 240 minutes.');

export const createStationSchema = z.object({
  name: requiredName('Station name'),
  isActive: z.boolean().default(true),
  warnAfterMin: minutes.default(5),
  lateAfterMin: minutes.default(10),
  mainCategoryIds: ids.default([]),
  categoryIds: ids.default([]),
});

export const updateStationSchema = z
  .object({ name: requiredName('Station name'), isActive: z.boolean(), warnAfterMin: minutes, lateAfterMin: minutes, mainCategoryIds: ids, categoryIds: ids })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update.');

export const staffStationsSchema = z.object({ stationIds: ids });

export const ticketActionSchema = z.object({ action: z.enum(['accept', 'ready', 'serve', 'seen']) });
