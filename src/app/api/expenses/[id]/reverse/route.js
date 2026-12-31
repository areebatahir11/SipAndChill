import { handle, ok, readJson } from '@/lib/http';
import { requireApi } from '@/lib/auth/guard';
import { PERMISSIONS as P } from '@/lib/permissions/codes.mjs';
import { reversePurchaseSchema } from '@/lib/validation/expenses';
import { reversePurchase } from '@/modules/inventory/service';

/** POST /api/expenses/:id/reverse { mode, reason, amount? } : fix a wrong stock purchase. Business Owner only (same permission as purge). */
export const POST = handle(async (request, { params }) => {
  const auth = await requireApi(request, P.EXPENSES_PURGE);
  const { id } = await params;
  return ok(await reversePurchase(auth, id, reversePurchaseSchema.parse(await readJson(request))));
});
