import { handle, ok, readJson } from '@/lib/http';
import { requireApi } from '@/lib/auth/guard';
import { PERMISSIONS as P } from '@/lib/permissions/codes.mjs';
import { updateStationSchema } from '@/lib/validation/kitchen';
import { deleteStation, updateStation } from '@/modules/kitchen/stations';

export const PATCH = handle(async (request, { params }) => {
  const auth = await requireApi(request, P.KITCHEN_MANAGE);
  const { id } = await params;
  return ok(await updateStation(auth, id, updateStationSchema.parse(await readJson(request))));
});

export const DELETE = handle(async (request, { params }) => {
  const auth = await requireApi(request, P.KITCHEN_MANAGE);
  const { id } = await params;
  await deleteStation(auth, id);
  return ok({ deleted: true });
});
