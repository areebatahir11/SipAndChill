import { NextResponse } from 'next/server';
import { handle, HttpError, readJson } from '@/lib/http';
import { requireApi } from '@/lib/auth/guard';
import { PERMISSIONS as P } from '@/lib/permissions/codes.mjs';
import { allow } from '@/lib/rate-limit.mjs';
import { exportBackupSchema } from '@/lib/validation/exports';
import { buildOwnerWorkbook } from '@/modules/exports/service';

export const dynamic = 'force-dynamic';
export const maxDuration = 60; // seconds (a month of orders takes a few seconds)

// Owner's Excel copy of their own business data.
// Same permission as Shop Settings (Business Owner only). The cafe is taken from the session, never from the request.
export const POST = handle(async (request) => {
  const auth = await requireApi(request, P.SETTINGS_MANAGE);
  if (!allow(`export:${auth.tenantId}`, { max: 6, windowMs: 10 * 60_000 })) throw new HttpError(429, 'Too many downloads in a short time. Please wait a few minutes and try again.', 'RATE_LIMITED');
  const input = exportBackupSchema.parse(await readJson(request));
  const { buffer, fileName } = await buildOwnerWorkbook(auth, input);
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Content-Length': String(buffer.length),
      'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
