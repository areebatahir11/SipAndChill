import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { buildWorkbook, colName, serialOfDay, serialOfInstant, xmlText } from './xlsx.mjs';
import { readXlsx } from '../menu/import/xlsx.mjs'; // the project's own independent reader

// tiny zip reader for the tests: returns { name: text }
function unzip(buf) {
  const out = {}; const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const n = buf.readUInt16LE(eocd + 10); let p = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < n; i += 1) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl);
    const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
    const data = buf.subarray(start, start + csize);
    out[name] = (method === 8 ? inflateRawSync(data) : data).toString('utf8');
    p += 46 + nl + el + cl;
  }
  return out;
}
const sheet = (rows, columns) => ({ name: 'Orders', title: 'T', note: 'N', columns: columns ?? [{ header: 'Name', type: 'text' }, { header: 'Amount', type: 'money', total: true }], rows });

test('colName gives spreadsheet column letters', () => {
  assert.deepEqual([0, 25, 26, 27, 51, 52, 701, 702].map(colName), ['A', 'Z', 'AA', 'AB', 'AZ', 'BA', 'ZZ', 'AAA']);
});

test('the file is a valid package with every required part', () => {
  const parts = unzip(buildWorkbook({ sheets: [sheet([['a', 1]]), { ...sheet([]), name: 'Second' }] }));
  for (const need of ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml']) assert.ok(parts[need], need);
  assert.match(parts['xl/workbook.xml'], /<sheet name="Orders"[^>]*r:id="rId1"/);
});

test('the project\'s own xlsx reader can read what we write (header row and data rows)', () => {
  const rows = readXlsx(buildWorkbook({ sheets: [sheet([['Zinger', 450.5], ['Cola', 120]])] }));
  const flat = rows.map((r) => r.join('|'));
  assert.ok(flat.some((l) => l.startsWith('Name|Amount')), flat.join(' / '));
  assert.ok(flat.some((l) => l.startsWith('Zinger|450.5')));
});

test('text that looks like a formula is stored as TEXT, never as a formula', () => {
  const xml = unzip(buildWorkbook({ sheets: [sheet([['=HYPERLINK("http://x","y")', 1], ['+cmd|calc', 2], ['@SUM(A1)', 3], ['-1+1', 4]])] }))['xl/worksheets/sheet1.xml'];
  const dataPart = xml.slice(xml.indexOf('<row r="5"'));
  assert.equal((dataPart.match(/<f>/g) || []).length, 0, 'no formulas in data rows');
  assert.equal((dataPart.match(/t="inlineStr"/g) || []).length, 4);
});

test('characters that would corrupt the file are removed or escaped', () => {
  assert.equal(xmlText('a\u0000b\u0007c'), 'abc');
  assert.equal(xmlText('<b>&"x"</b>'), '&lt;b&gt;&amp;&quot;x&quot;&lt;/b&gt;');
  assert.equal(xmlText('lone\uD800surrogate'), 'lonesurrogate');
  assert.equal(xmlText('چائے ☕ 🍕'), 'چائے ☕ 🍕');
  const xml = unzip(buildWorkbook({ sheets: [sheet([['x'.repeat(40000), 1]])] }))['xl/worksheets/sheet1.xml'];
  assert.ok(!xml.includes('x'.repeat(32001)), 'cell text is capped at 32,000 characters');
});

test('dates and times become real Excel numbers in shop time', () => {
  const day = new Date(Date.UTC(2026, 11, 17));
  assert.equal(serialOfDay(day), (Date.UTC(2026, 11, 17) - Date.UTC(1899, 11, 30)) / 864e5);
  // 07:30 UTC is 12:30 Pakistan time -> fraction 0.5208333
  const s = serialOfInstant(new Date(Date.UTC(2026, 11, 17, 7, 30)), 300);
  assert.ok(Math.abs(s - (serialOfDay(day) + 12.5 / 24)) < 1e-9);
  const xml = unzip(buildWorkbook({ sheets: [sheet([[day, 5]], [{ header: 'D', type: 'date' }, { header: 'A', type: 'money' }])] }))['xl/worksheets/sheet1.xml'];
  assert.match(xml, new RegExp(`<c r="A5" s="7"><v>${serialOfDay(day)}</v>`));
});

test('totals row uses SUBTOTAL over the data rows so it follows the filter', () => {
  const xml = unzip(buildWorkbook({ sheets: [sheet([['a', 10.25], ['b', 5.5]])] }))['xl/worksheets/sheet1.xml'];
  assert.match(xml, /<f>SUBTOTAL\(109,B5:B6\)<\/f><v>15.75<\/v>/);
  assert.match(xml, /<autoFilter ref="A4:B6"\/>/);
  assert.match(xml, /<pane ySplit="4" topLeftCell="A5"/);
});

test('sheet names are cleaned, shortened and unique', () => {
  const names = ['A/B:C*D?[E]', 'x'.repeat(50), 'Orders', 'orders'];
  const wb = unzip(buildWorkbook({ sheets: names.map((n) => ({ ...sheet([]), name: n })) }))['xl/workbook.xml'];
  const got = [...wb.matchAll(/<sheet name="([^"]*)"/g)].map((m) => m[1]);
  assert.equal(new Set(got.map((g) => g.toLowerCase())).size, 4);
  assert.ok(got.every((g) => g.length <= 31 && !/[\[\]:*?/\\]/.test(g)), got.join(' | '));
});

test('an empty sheet still produces a valid file', () => {
  const parts = unzip(buildWorkbook({ sheets: [sheet([])] }));
  assert.match(parts['xl/worksheets/sheet1.xml'], /<autoFilter ref="A4:B4"\/>/);
});

test('a workbook needs at least one sheet', () => assert.throws(() => buildWorkbook({ sheets: [] })));
