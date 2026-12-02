import { handle, ok, readJson } from '@/lib/http';
import { requireApi } from '@/lib/auth/guard';
import { PERMISSIONS as P } from '@/lib/permissions/codes.mjs';
import { remarksSchema } from '@/lib/validation/orders';
import { updateOrderRemarks } from '@/modules/orders/service';

// Saves (or clears) the remarks of ONE order. Touches nothing else: not totals, payments, stock or print state.
export const PUT = handle(async (request, { params }) => {
  const auth = await requireApi(request, P.ORDERS_CREATE);
  const { id } = await params;
  const { remarks } = remarksSchema.parse(await readJson(request));
  return ok(await updateOrderRemarks(auth, id, remarks));
});
