import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ROLE_DEFAULTS, PERMISSIONS } from '../../lib/permissions/codes.mjs';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const route = read('../../app/api/exports/backup/route.js');
const service = read('./service.js');
const schema = read('../../lib/validation/exports.js');

test('only the Business Owner role holds the permission the export needs', () => {
  const holders = Object.entries(ROLE_DEFAULTS).filter(([, r]) => r.permissions.includes(PERMISSIONS.SETTINGS_MANAGE)).map(([code]) => code);
  assert.deepEqual(holders, ['OWNER']);
});

test('the route checks sign-in + permission before doing anything, and is wrapped in handle()', () => {
  assert.match(route, /export const POST = handle\(/);
  const guard = route.indexOf('requireApi(request, P.SETTINGS_MANAGE)');
  assert.ok(guard > -1, 'requireApi with SETTINGS_MANAGE');
  assert.ok(guard < route.indexOf('await readJson('), 'guard runs before the body is read');
  assert.ok(guard < route.indexOf('buildOwnerWorkbook('), 'guard runs before any data is read');
});

test('the cafe comes from the session, never from the request', () => {
  assert.doesNotMatch(schema.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''), /tenant/i, 'the request schema has no tenant field');
  assert.match(schema, /\.strict\(\)/, 'unknown fields (such as tenantId) are rejected');
  assert.doesNotMatch(route, /input\.tenant|body\.tenant|searchParams/);
  assert.match(service, /const tenantId = auth\.tenantId/);
});

test('EVERY database read in the service is filtered by tenantId', () => {
  const reads = [...service.matchAll(/(?:readAll\(\s*prisma\.\w+|prisma\.\w+\.find\w+\()[\s\S]*?(?=\n\s*(?:const|prisma\.|\]\)|\/\/)|$)/g)].map((m) => m[0]);
  assert.ok(reads.length >= 14, `found ${reads.length} reads`);
  const wheres = [...service.matchAll(/where: \{([^}]*)/g)].map((m) => m[1]);
  assert.ok(wheres.length >= 14);
  for (const w of wheres) assert.match(w.trim(), /^tenantId\b/, `where clause without tenantId first: ${w}`);
});

test('related rows are filtered through their order\'s cafe too (items, payments)', () => {
  assert.match(service, /orderItem[\s\S]*?order: \{ tenantId,/);
  assert.match(service, /payment[\s\S]*?order: \{ tenantId,/);
});

test('the service never writes business data and never selects secrets', () => {
  assert.doesNotMatch(service, /\.(create|update|upsert|delete|deleteMany|updateMany|createMany)\(/);
  assert.doesNotMatch(service, /passwordHash|tokenHash|otpHash|internalNote|monthlyFee|billingStatus|ipAddress|isPlatformAdmin|prisma\.(user|session|passwordResetOtp|signupRequest|tenant)\./);
  assert.match(service, /user: \{ select: \{ name: true \} \}/, 'staff are looked up by name only');
  assert.equal([...service.matchAll(/user: \{ select: \{([^}]*)\}/g)].every((m) => m[1].trim() === 'name: true'), true);
});

test('the download is never cached and is sent as an attachment', () => {
  assert.match(route, /Cache-Control': 'no-store, private'/);
  assert.match(route, /Content-Disposition': `attachment;/);
});
