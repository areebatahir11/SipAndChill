import { handle, ok, readJson } from '@/lib/http';
import { requireApi } from '@/lib/auth/guard';
import { PERMISSIONS as P } from '@/lib/permissions/codes.mjs';
import { ticketActionSchema } from '@/lib/validation/kitchen';
import { actOnTicket } from '@/modules/kitchen/service';

/** One button on a ticket. Which buttons a role may press is decided in the service (lib/kitchen/rules). */
export const PATCH = handle(async (request, { params }) => {
  const auth = await requireApi(request, [P.KITCHEN_PREPARE, P.KITCHEN_SERVE]);
  const { id } = await params;
  const { action } = ticketActionSchema.parse(await readJson(request));
  return ok(await actOnTicket(auth, id, action));
});
