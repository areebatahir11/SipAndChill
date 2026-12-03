import { handle, ok, readJson } from '@/lib/http';
import { requireApi } from '@/lib/auth/guard';
import { PERMISSIONS as P } from '@/lib/permissions/codes.mjs';
import { updateMainCategorySchema } from '@/lib/validation/menu';
import { updateMainCategory, deleteMainCategory } from '@/modules/menu/main-categories';

export const PATCH = handle(async (request, { params }) => {
  const auth = await requireApi(request, P.CATEGORIES_MANAGE);
  const { id } = await params;
  return ok(await updateMainCategory(auth, id, updateMainCategorySchema.parse(await readJson(request))));
});

export const DELETE = handle(async (request, { params }) => {
  const auth = await requireApi(request, P.CATEGORIES_MANAGE);
  const { id } = await params;
  await deleteMainCategory(auth, id);
  return ok({ deleted: true });
});
