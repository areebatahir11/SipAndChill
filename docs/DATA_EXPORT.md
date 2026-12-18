# Data Export (Excel copy of the owner's business data)

**What it is.** In **Shop Settings > Data Export** the Business Owner downloads a formatted Excel file (`.xlsx`) with their own orders,
items sold, payments, expenses, stock movements, menu, stock levels, suppliers and recipes. If anything ever happens to the database,
the cafe still has its sales and expense history on its own computer.

**What it is not.** It is **not** a full database backup and cannot be loaded back into the software by itself. Staff accounts,
passwords, sessions and system settings are never included. (The file's *Read Me* sheet and the screen say this in plain words.)

## Safe to deploy on the live app
- **No database change, no migration**, no new permission, no new dependency.
- Only **one existing file changed**: `src/app/(dashboard)/settings/page.js` (it now also shows the new card). Everything else is new.
- Read-only: the export never writes business data (a test enforces this). It only adds one line to the audit log (`export.business_data`).
- Rollback: revert the pull request. Nothing else to undo.

## Files
| New | Purpose |
|---|---|
| `src/app/api/exports/backup/route.js` | `POST /api/exports/backup`: sign-in + permission check, rate limit, sends the file |
| `src/modules/exports/service.js` | Reads the owner's data (tenant-scoped, in pages of 2,000 rows), builds the workbook, writes the audit entry |
| `src/lib/export/sheets.mjs` | Columns, labels and the Read Me sheet (pure, no database) |
| `src/lib/export/xlsx.mjs` | Dependency-free Excel writer: header colours, frozen header, filters, number/date formats, totals |
| `src/lib/validation/exports.js` | Accepts only `range` (+ `from`/`to`); anything else, such as a `tenantId`, is rejected |
| `src/features/settings/DataExportCard.js` | The card on Shop Settings |
| `*.test.mjs` (3 files) | 25 automated tests (run with `npm test`) |
| `docs/DATA_EXPORT.md` | This file |

## How it protects each cafe's data
- **Who:** only the permission `settings.manage`, which only the **Business Owner** role has (Managers, Cashiers, Inventory and Kitchen staff get 403; signed-out gets 401). A test fails if another role ever gains it.
- **Which cafe:** always `auth.tenantId` from the signed-in session. The request cannot name a cafe, and extra fields are rejected.
- **Every query** has `tenantId` first in its `where`; items and payments are also filtered through their order's cafe. A test scans the code and fails if any query loses the filter.
- **Names** of categories, suppliers and staff are looked up from the same cafe only. For staff, only the **name** is read (no e-mail, no password data).
- **Limits:** a period of at most 366 days; at most 150,000 rows per file (a friendly message asks for a shorter period); 6 downloads per 10 minutes per cafe.
- **The file** is built in memory, sent with `Cache-Control: no-store`, and never stored on the server.
- **Excel safety:** all text is stored as text, so a value such as `=1+1` typed into a remark can never run as a formula.

## What the owner sees in the file
`Read Me` (quick figures + what each sheet contains), `Orders`, `Order Items`, `Payments`, `Expenses`, `Menu Items`, `Menu Sections`,
`Stock Items`, `Stock Movements`, `Suppliers`, `Recipes`. Header row is frozen and filterable; money, dates and quantities are real
numbers/dates; the *Total* row follows the filter (untick "Cancelled" / "Voided" in the Status filter for true sales / spending).

## Before you tell the client (15-minute check on a Vercel preview with two test cafes)
1. Owner of cafe A: Shop Settings shows **Data Export**; "This month" downloads `CafeName_Backup_YYYY-MM-DD.xlsx`; it opens in Excel with all sheets.
2. The file contains **only** cafe A's names, orders, suppliers and staff names. Repeat for cafe B.
3. Manager, Cashier and a signed-out browser: the card is not reachable (Shop Settings redirects) and a direct `POST /api/exports/backup` returns 403 / 401.
4. In the browser developer tools, send the request again with `"tenantId":"<cafe B id>"` in the body while signed in as A: must answer 400.
5. Custom range of 400 days: friendly message. Custom range of one day: only that day's orders/expenses.
6. Download a busy real month and check the time (expected: a few seconds) and that Sales in the Read Me matches your Sales Summary.
7. Check the audit log has an `export.business_data` entry.

## What was and was not verified (be aware)
**Verified here:** 48/48 project tests pass; files open in two independent readers (openpyxl, LibreOffice) and were checked visually; export service run against a real PostgreSQL 16
with your real schema and two cafes: every query carried the right `tenantId`, zero cells from the other cafe in either file, row counts equal the database, date presets and invalid ranges
behave; 25,199 orders (75,597 rows) exported in 1.9 s using about 250 MB; the row limit refuses bigger exports; the card works in a real browser (desktop and phone width, download, error message);
the security tests were proven by breaking the code on purpose (4 of 4 breaks caught).
**Not verified here (this sandbox could not):** the real Prisma engine (a stand-in ran the same where-clauses as SQL), a full `next build` (it compiled, but stopped at "collect page data" because Prisma could not be generated), real Supabase latency, Vercel's function limits, and opening the file in Microsoft Excel itself. The preview checklist above covers these.
**Remaining risks:** the rate limit is per server instance (best effort on Vercel); tenant isolation still depends on application code, not database policies (this was already true for the whole app).
