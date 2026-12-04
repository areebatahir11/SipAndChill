import { handle, ok } from '@/lib/http';
import { requireApi } from '@/lib/auth/guard';
import { keepSessionAlive } from '@/lib/auth/session';
import { hasPermission, PERMISSIONS as P } from '@/lib/permissions/codes.mjs';
import { getBoard } from '@/modules/kitchen/service';

export const dynamic = 'force-dynamic';

/** The live board. Polled by kitchen screens and the counter. */
export const GET = handle(async (request) => {
  const auth = await requireApi(request, P.KITCHEN_VIEW);
  if (hasPermission(auth.permissions, P.KITCHEN_PREPARE)) await keepSessionAlive(auth.sessionId);
  return ok(await getBoard(auth), { headers: { 'Cache-Control': 'no-store' } });
});
