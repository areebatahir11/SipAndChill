import { handle, ok, readJson } from '@/lib/http';
import { requireApi } from '@/lib/auth/guard';
import { PERMISSIONS as P } from '@/lib/permissions/codes.mjs';
import { staffStationsSchema } from '@/lib/validation/kitchen';
import { setStaffStations } from '@/modules/kitchen/stations';

export const PUT = handle(async (request, { params }) => {
  const auth = await requireApi(request, P.KITCHEN_MANAGE);
  const { userId } = await params;
  await setStaffStations(auth, userId, staffStationsSchema.parse(await readJson(request)).stationIds);
  return ok({ saved: true });
});
