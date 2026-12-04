import { handle, ok, readJson } from '@/lib/http';
import { requireApi } from '@/lib/auth/guard';
import { PERMISSIONS as P } from '@/lib/permissions/codes.mjs';
import { createDiscountSchema } from '@/lib/validation/discounts';
import { createDiscount } from '@/modules/menu/discounts';

// Held by the Business Owner and Managers (the people who may change menu prices). The business is taken from the session.
export const POST = handle(async (request) => {
  const auth = await requireApi(request, P.PRODUCTS_MANAGE);
  return ok(await createDiscount(auth, createDiscountSchema.parse(await readJson(request))), { status: 201 });
});
