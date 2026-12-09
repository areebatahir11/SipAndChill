# Kitchen Display update: station numbers + lighter polling (4 Dec 2026)

Two changes to the Kitchen Display (KDS). Nothing else was touched: no existing API, route, price, theme or order logic changed.

## 1. Station number + overall order number on every ticket
| What | Meaning | Restarts |
|---|---|---|
| Big `#1` | This **station's** own count for the day (Fast Food #1, #2... / Steak & Grill #1... / Sip & Chill #1...) | every business day (Asia/Karachi) |
| Black `Order #7` chip | The **whole order's** number: the same one printed on the customer's receipt | every business day |

Example: today's 7th order has a steak and a shake. The grill sees **#1 (Order #7)**, the drinks counter sees **#3 (Order #7)**.
Cancelled orders keep their numbers. Old tickets without a station number show the order number only.
The counter strip shows `#7 · Ready`, with `Steak & Grill #1` underneath.

How it works: `KitchenTicket` gets two nullable columns, `businessDate` and `stationNo`. The number is assigned inside the same
database transaction that saves the order (which already holds the shop's lock), so two orders can never get the same number.
A unique index on `(stationId, businessDate, stationNo)` guarantees it even if that ever failed. The API only gained a new field, `stationNo`.

## 2. Lighter polling (protects the hosting request quota)
Every poll is one serverless request. Pace is now set in one file, `src/lib/kitchen/polling.mjs`:

| Screen | Orders open | Board empty | Stops itself after |
|---|---|---|---|
| Kitchen staff | every 4 s (as before) | every 8 s | 3 h with no orders and no touch |
| Owner / manager viewing | every 6 s (as before) | every 20 s | 30 min with no orders and no touch |
| Counter strip (Take Orders) | every 6 s (as before) | every 60 s | never (it refreshes at once when an order is placed) |

- A failed request is retried at the fast pace, so a dropped connection recovers quickly.
- The red "Not connected" bar allows for the slower pace, so it does not show falsely.
- A paused screen shows a red bar: **tap it to start again**. Any tap, key press or action also counts as activity.
- Worst case when a quiet kitchen screen has no orders: a new order is noticed within 8 s instead of 4 s.

**Honest expectation:** requests are saved during slow hours, at night and on forgotten tablets (a tablet left on overnight used to make about 21,600 requests a day; now it stops after 3 hours of nothing). During a continuously busy shift the pace is the same as before, so the saving there is zero. Check Vercel > Usage for the real numbers.

To tune it, edit only the numbers in `POLL` (`src/lib/kitchen/polling.mjs`); the tests protect the safety limits (a cook never polls slower than 8 s when idle, never pauses before 3 h).

## Deploy (order matters, this is a live app)
1. **Back up** the production database.
2. Replace the files from this update. Run `npm install`, `npm test`, `npm run build`. Stop if the build fails.
3. `npx prisma migrate deploy` applies `20261204180000_kitchen_station_numbers` (and `20261204120000_kitchen_display` if not yet applied).
   It only adds two nullable columns and one index to `KitchenTicket` and numbers the existing tickets. Safe while the old code is running.
4. Push the code. **Never deploy the code before the migration**: creating an order would fail on the missing columns.
5. Never run `prisma migrate dev` or `migrate reset` on production.

**Rollback:** redeploy the previous code. The two extra columns are ignored by the old code.

## Check on a test database (10 minutes)
1. Two stations (e.g. Steak & Grill, Sip & Chill). Place: burger-type order, a drink, then an order with a steak and a drink.
   Expect station numbers to count per station and the chip to show the same overall order number on both tickets.
2. Cancel an order: both tickets turn red; the numbers are not reused by the next order.
3. Place an order after midnight (or change the test clock): both numbers restart at 1.
4. Leave the kitchen screen with no orders: it keeps checking (every 8 s). Set `pauseAfterMs` low on the test copy to see the pause bar, then tap it.
5. Place an order from the counter while its strip is idle: the strip updates at once, then speeds up to 6 s.

## Known limits
- Still polling (not push). A locked phone or background tab can stop updates and sound.
- Next steps when ready: Supabase Realtime "signal" (a Pro-plan decision, needs a security design because the app has its own sessions), and archiving old tickets.
