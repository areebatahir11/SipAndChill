import { handle, ok, readJson } from '@/lib/http';
import { requireApi } from '@/lib/auth/guard';
import { PERMISSIONS as P } from '@/lib/permissions/codes.mjs';
import { updateDiscountSchema } from '@/lib/validation/discounts';
import { deleteDiscount, updateDiscount } from '@/modules/menu/discounts';

export const PATCH = handle(async (request, { params }) => {
  const auth = await requireApi(request, P.PRODUCTS_MANAGE);
  const { id } = await params;
  return ok(await updateDiscount(auth, id, updateDiscountSchema.parse(await readJson(request))));
});

export const DELETE = handle(async (request, { params }) => {
  const auth = await requireApi(request, P.PRODUCTS_MANAGE);
  const { id } = await params;
  await deleteDiscount(auth, id);
  return ok({ deleted: true });
});
