import { handle, ok, readJson } from '@/lib/http';
import { requireApi } from '@/lib/auth/guard';
import { PERMISSIONS as P } from '@/lib/permissions/codes.mjs';
import { createStationSchema } from '@/lib/validation/kitchen';
import { createStation, getSetup } from '@/modules/kitchen/stations';

export const GET = handle(async (request) => {
  const auth = await requireApi(request, P.KITCHEN_MANAGE);
  return ok(await getSetup(auth.tenantId));
});

export const POST = handle(async (request) => {
  const auth = await requireApi(request, P.KITCHEN_MANAGE);
  return ok(await createStation(auth, createStationSchema.parse(await readJson(request))), { status: 201 });
});
