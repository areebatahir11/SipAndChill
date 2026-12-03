import { handle, ok, readJson } from '@/lib/http';
import { requireApi } from '@/lib/auth/guard';
import { PERMISSIONS as P } from '@/lib/permissions/codes.mjs';
import { createMainCategorySchema, reorderSchema } from '@/lib/validation/menu';
import { listMainCategories, createMainCategory, reorderMainCategories } from '@/modules/menu/main-categories';

export const GET = handle(async (request) => {
  const auth = await requireApi(request, P.CATEGORIES_VIEW);
  return ok(await listMainCategories(auth.tenantId));
});

export const POST = handle(async (request) => {
  const auth = await requireApi(request, P.CATEGORIES_MANAGE);
  return ok(await createMainCategory(auth, createMainCategorySchema.parse(await readJson(request))), { status: 201 });
});

/** Tab order. */
export const PUT = handle(async (request) => {
  const auth = await requireApi(request, P.CATEGORIES_MANAGE);
  return ok(await reorderMainCategories(auth, reorderSchema.parse(await readJson(request)).ids));
});
