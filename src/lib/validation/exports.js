import { z } from 'zod';

/** What the owner may ask for. Nothing else is accepted: no tenant id, no table names, no file paths. */
export const exportBackupSchema = z
  .object({
    range: z.enum(['thisMonth', 'prevMonth', 'last30', 'custom']).default('thisMonth'),
    from: z.string().trim().max(10).optional(),
    to: z.string().trim().max(10).optional(),
  })
  .strict();
