// Dependency-free .xlsx WRITER (an .xlsx is a zip of XML files). Pure ESM: used by the export service and the tests.
// Produces a clean, readable workbook: title + note rows, an optional "total of the visible rows" row, a dark header row,
// frozen header, filter buttons, sized columns, real numbers/dates (so Excel can sort, filter and sum them).
// Text is always written as a text cell, so a value like "=1+1" is shown as text and never runs as a formula.
import { deflateRawSync } from 'node:zlib';

const BRAND = { header: 'FF2C1D44', headerText: 'FFFFFFFF', total: 'FFF1E7EE', note: 'FF675B7B', line: 'FFD9CFE0' };
const DAY = 864e5;
const MAX_TEXT = 32000; // Excel cell limit is 32,767 characters

// ---- CRC32 + zip (store nothing uncompressed except tiny parts; everything deflated) -----------------------------------------
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n += 1) { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

function zip(files) { // files: [{ name, data: Buffer }]
  const local = [], central = []; let offset = 0;
  const dosTime = 0x0000, dosDate = (46 << 9) | (1 << 5) | 1; // fixed 2026-01-01 so output is reproducible
  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8'), raw = f.data, packed = deflateRawSync(raw, { level: 6 }), crc = crc32(raw);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8);
    lh.writeUInt16LE(dosTime, 10); lh.writeUInt16LE(dosDate, 12); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(packed.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(name.length, 26);
    local.push(lh, name, packed);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(8, 10);
    ch.writeUInt16LE(dosTime, 12); ch.writeUInt16LE(dosDate, 14); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(packed.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(offset, 42);
    central.push(ch, name);
    offset += 30 + name.length + packed.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, cd, end]);
}

// ---- XML helpers -------------------------------------------------------------------------------------------------------------
// Characters XML 1.0 cannot hold (control chars, lone surrogates) would make Excel report a corrupt file, so they are dropped.
const BAD_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
export const xmlText = (v) => String(v).replace(BAD_XML, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function colName(i) { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; }

/** Excel serial number of a date. Date columns hold a UTC-midnight Date (a calendar day); datetime columns are shifted to shop time. */
export const serialOfDay = (d) => Math.floor(d.getTime() / DAY) + 25569;
export const serialOfInstant = (d, offsetMin) => (d.getTime() + offsetMin * 60000) / DAY + 25569;

// ---- styles ------------------------------------------------------------------------------------------------------------------
// cellXfs index map (kept in one place so sheet code and styles.xml cannot drift apart)
const S = { default: 0, header: 1, title: 2, note: 3, money: 4, qty: 5, int: 6, date: 7, datetime: 8, totalLabel: 9, totalMoney: 10, bold: 11, section: 12, center: 13, wrap: 14, totalInt: 15 };
const TYPE_STYLE = { text: S.default, int: S.int, money: S.money, qty: S.qty, date: S.date, datetime: S.datetime, status: S.center, id: S.center };

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="3"><numFmt numFmtId="164" formatCode="dd\\-mmm\\-yyyy"/><numFmt numFmtId="165" formatCode="dd\\-mmm\\-yyyy\\ hh:mm"/><numFmt numFmtId="166" formatCode="#,##0.###"/></numFmts>
<fonts count="6">
<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="11"/><color rgb="${BRAND.headerText}"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="16"/><color rgb="${BRAND.header}"/><name val="Calibri"/><family val="2"/></font>
<font><i/><sz val="10"/><color rgb="${BRAND.note}"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="12"/><color rgb="${BRAND.header}"/><name val="Calibri"/><family val="2"/></font>
</fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="${BRAND.header}"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="${BRAND.total}"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>
<border><left/><right/><top/><bottom style="thin"><color rgb="${BRAND.line}"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="16">
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="4" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="1" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left"/></xf>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left"/></xf>
<xf numFmtId="0" fontId="4" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="4" fontId="4" fillId="3" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>
<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="1" fontId="4" fillId="3" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

// ---- sheet builder -----------------------------------------------------------------------------------------------------------
const textCell = (ref, text, style) => {
  const t = String(text).slice(0, MAX_TEXT);
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xmlText(t)}</t></is></c>`;
};
const numCell = (ref, n, style) => `<c r="${ref}" s="${style}"><v>${n}</v></c>`;
const blankCell = (ref, style) => `<c r="${ref}" s="${style}"/>`;

function cellFor(ref, value, type, offsetMin) {
  const style = TYPE_STYLE[type] ?? S.default;
  if (value === null || value === undefined || value === '') return blankCell(ref, style);
  switch (type) {
    case 'int': case 'money': case 'qty': case 'id': { const n = Number(value); return Number.isFinite(n) ? numCell(ref, n, style) : textCell(ref, value, S.default); }
    case 'date': { const d = value instanceof Date ? value : new Date(value); return Number.isNaN(d.getTime()) ? blankCell(ref, style) : numCell(ref, serialOfDay(d), style); }
    case 'datetime': { const d = value instanceof Date ? value : new Date(value); return Number.isNaN(d.getTime()) ? blankCell(ref, style) : numCell(ref, Number(serialOfInstant(d, offsetMin).toFixed(6)), style); }
    default: return textCell(ref, typeof value === 'boolean' ? (value ? 'Yes' : 'No') : value, style);
  }
}

const HEADER_ROW = 4;      // rows 1-3: title, note, totals
const FIRST_DATA_ROW = 5;

/**
 * sheet = { name, title, note, columns: [{ header, type, width, total? }], rows: [[...]] }
 * type: text | int | id (centred number) | money | qty | date | datetime | status (centred text). total:true adds a SUBTOTAL over the visible (filtered) rows.
 */
function sheetXml(sheet, offsetMin) {
  const { columns, rows } = sheet;
  const last = FIRST_DATA_ROW + rows.length - 1;
  const lastCol = colName(columns.length - 1);
  const out = [];
  out.push('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">');
  out.push(`<sheetViews><sheetView workbookViewId="0"${sheet.first ? ' tabSelected="1"' : ''}><pane ySplit="${HEADER_ROW}" topLeftCell="A${FIRST_DATA_ROW}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft"/></sheetView></sheetViews>`);
  out.push('<sheetFormatPr defaultRowHeight="15"/>');
  out.push(`<cols>${columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width ?? 14}" customWidth="1"/>`).join('')}</cols>`);
  out.push('<sheetData>');
  out.push(`<row r="1" ht="26" customHeight="1">${textCell('A1', sheet.title ?? sheet.name, S.title)}</row>`);
  out.push(`<row r="2">${sheet.note ? textCell('A2', sheet.note, S.note) : ''}</row>`);
  // Row 3: totals of the visible rows (they follow the filter buttons)
  const anyTotal = columns.some((c) => c.total) && rows.length > 0;
  const totalCells = [];
  if (anyTotal) {
    let labelDone = false;
    columns.forEach((c, i) => {
      const ref = `${colName(i)}3`;
      if (c.total) {
        const sum = rows.reduce((s, r) => s + (Number(r[i]) || 0), 0);
        totalCells.push(`<c r="${ref}" s="${c.type === 'money' ? S.totalMoney : S.totalInt}"><f>SUBTOTAL(109,${colName(i)}${FIRST_DATA_ROW}:${colName(i)}${last})</f><v>${Number(sum.toFixed(3))}</v></c>`);
      } else if (!labelDone) { totalCells.push(textCell(ref, sheet.totalLabel ?? 'Total of the rows shown', S.totalLabel)); labelDone = true; }
      else totalCells.push(blankCell(ref, S.totalLabel));
    });
  }
  out.push(`<row r="3">${totalCells.join('')}</row>`);
  out.push(`<row r="${HEADER_ROW}" ht="30" customHeight="1">${columns.map((c, i) => textCell(`${colName(i)}${HEADER_ROW}`, c.header, S.header)).join('')}</row>`);
  rows.forEach((r, ri) => {
    const n = FIRST_DATA_ROW + ri;
    out.push(`<row r="${n}">${columns.map((c, i) => cellFor(`${colName(i)}${n}`, r[i], c.type, offsetMin)).join('')}</row>`);
  });
  out.push('</sheetData>');
  out.push(`<autoFilter ref="A${HEADER_ROW}:${lastCol}${Math.max(last, HEADER_ROW)}"/>`);
  out.push('<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToHeight="0"/>');
  out.push('</worksheet>');
  return out.join('');
}

// "Read Me" sheet: free-form lines, not a table. Line = [a, b, c, kind]
//   title | section : heading in column A          para : paragraph across A:C (wrapped)
//   kv : label in A, text in B:C (wrapped)         money : label in A, amount in B, note in C      (default) label, number/text, note
function readMeXml(sheet) {
  const w = sheet.widths ?? [38, 18, 62];
  const total = w[0] + w[1] + w[2];
  const rowsFor = (len, width) => Math.max(1, Math.ceil(len / Math.max(10, width * 1.05)));
  const out = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'];
  out.push(`<sheetViews><sheetView workbookViewId="0" showGridLines="0"${sheet.first ? ' tabSelected="1"' : ''}/></sheetViews><sheetFormatPr defaultRowHeight="15"/>`);
  out.push(`<cols>${w.map((n, i) => `<col min="${i + 1}" max="${i + 1}" width="${n}" customWidth="1"/>`).join('')}</cols><sheetData>`);
  const merges = [];
  sheet.lines.forEach((line, i) => {
    const r = i + 1;
    const [a = '', b = '', c = '', kind = ''] = line;
    const cells = []; let ht = 0;
    if (kind === 'title') { cells.push(textCell(`A${r}`, a, S.title)); ht = 28; }
    else if (kind === 'section') { cells.push(textCell(`A${r}`, a, S.section)); if (b !== '') cells.push(textCell(`B${r}`, b, S.section)); if (c !== '') cells.push(textCell(`C${r}`, c, S.section)); }
    else if (kind === 'para') { cells.push(textCell(`A${r}`, a, S.wrap)); merges.push(`A${r}:C${r}`); ht = 15 * rowsFor(String(a).length, total) + 3; }
    else if (kind === 'kv') { cells.push(textCell(`A${r}`, a, S.bold)); cells.push(textCell(`B${r}`, b, S.wrap)); merges.push(`B${r}:C${r}`); ht = 15 * rowsFor(String(b).length, w[1] + w[2]) + 2; }
    else {
      if (a !== '') cells.push(textCell(`A${r}`, a, S.wrap));
      if (b !== '') cells.push(typeof b === 'number' ? numCell(`B${r}`, b, kind === 'money' ? S.money : S.int) : textCell(`B${r}`, b, S.wrap));
      if (c !== '') cells.push(textCell(`C${r}`, c, S.wrap));
    }
    out.push(`<row r="${r}"${ht ? ` ht="${ht}" customHeight="1"` : ''}>${cells.join('')}</row>`);
  });
  out.push('</sheetData>');
  if (merges.length) out.push(`<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`);
  out.push('<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToHeight="0"/></worksheet>');
  return out.join('');
}

const safeSheetName = (n, used) => {
  let base = String(n).replace(/[\[\]:*?/\\]/g, ' ').trim().slice(0, 31) || 'Sheet';
  let name = base, k = 2;
  while (used.has(name.toLowerCase())) name = `${base.slice(0, 28)} ${k++}`;
  used.add(name.toLowerCase());
  return name;
};

/**
 * buildWorkbook({ sheets, offsetMin }) -> Buffer (.xlsx)
 * A sheet is either a table ({ name, title, note, columns, rows }) or a read-me ({ name, lines: [[a, b, c, kind]] }).
 */
export function buildWorkbook({ sheets, offsetMin = 300, creator = 'Cafe SaaS' }) {
  if (!sheets?.length) throw new Error('A workbook needs at least one sheet.');
  const used = new Set();
  const prepared = sheets.map((s, i) => ({ ...s, first: i === 0, name: safeSheetName(s.name, used) }));
  const files = [];
  files.push({ name: '[Content_Types].xml', data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>${prepared.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`) });
  files.push({ name: '_rels/.rels', data: Buffer.from('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>') });
  files.push({ name: 'docProps/core.xml', data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:creator>${xmlText(creator)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:created></cp:coreProperties>`) });
  files.push({ name: 'xl/workbook.xml', data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${prepared.map((s, i) => `<sheet name="${xmlText(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`) });
  files.push({ name: 'xl/_rels/workbook.xml.rels', data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${prepared.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${prepared.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`) });
  files.push({ name: 'xl/styles.xml', data: Buffer.from(STYLES_XML) });
  prepared.forEach((s, i) => files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: Buffer.from(s.lines ? readMeXml(s) : sheetXml(s, offsetMin)) }));
  return zip(files);
}
