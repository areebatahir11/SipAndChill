import { handle, ok } from '@/lib/http';
import { requirePlatformApi } from '@/lib/auth/platform-guard';
import { listMainCategories } from '@/modules/menu/main-categories';

/** This client's main categories: the choices offered on the menu import screen. */
export const GET = handle(async (request, { params }) => {
  await requirePlatformApi(request);
  const { id } = await params;
  const rows = await listMainCategories(id);
  return ok(rows.map(({ id: mainId, name, icon, isActive, categories }) => ({ id: mainId, name, icon, isActive, categories: categories.map((c) => c.name) })));
});
