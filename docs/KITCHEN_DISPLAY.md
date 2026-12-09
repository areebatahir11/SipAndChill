# Kitchen Display (KDS)

Any business can send part of its menu to a kitchen screen. Nothing is preset: each business creates its own stations.
A business with no station behaves exactly as before.

## Deploy on the live app (order matters)
`.env` for step 3 must point at the database you mean to change.
1. **Back up** the production database.
2. Extract this update into the project folder (replace files). Run `npm install`, `npm test`, `npm run build`.
   `npm install` regenerates the Prisma client. If the build fails, stop: do not deploy.
3. Try it against a **test database** first if you can, then on production: `npx prisma migrate deploy`
   (migration `20261204120000_kitchen_display`). It only adds tables, one index, the permissions and the Kitchen Staff role,
   and locks the new tables with RLS. The old code keeps working on the migrated database.
   Then also applies `20261204180000_kitchen_station_numbers` (station numbers, below): two nullable columns and one index on
   `KitchenTicket`, with a backfill of today's existing tickets. `migrate deploy` runs both in order.
4. Push the code. **Never deploy the code before the migration.** No `db:seed` is needed.
5. Never run `prisma migrate dev` or `migrate reset` against production.

**Rollback:** redeploy the previous version. The extra tables are ignored by the old code.

## Set up a shop (Owner or Manager)
1. **Kitchen Screen > Kitchen setup > Add station** (e.g. "Grill Kitchen"), tick the main category or categories it cooks.
2. **My Team > Add staff**, role **Kitchen Staff**.
3. Optional: in Kitchen setup limit a person to some stations (nothing ticked = all stations of that shop).
4. On the kitchen device sign in with that login, tap **Start kitchen screen** (turns sound on), then **Full screen**.
5. Reload the counter once so it starts showing kitchen status.

## Flow and permissions
`New order -> Acknowledge & Preparing -> Ready -> Served` (order cancelled: red alert until "OK, seen").

| Role | Sees | Can press |
|---|---|---|
| Kitchen Staff (`kitchen.view`, `kitchen.prepare`) | own stations, no money | Acknowledge, Ready, Served (after Ready), OK seen |
| Cashier (`kitchen.view`, `kitchen.serve`) | own orders | Served (second tap if not Ready) |
| Owner, Manager (`kitchen.view`, `kitchen.manage`) | all stations | nothing on tickets; setup only |
| Inventory Staff | nothing | nothing |

## Kitchen device
- Phone, tablet, or a TV/LED with a modern browser (or an Android box). Needs internet.
- Sound needs one tap after every page load. Check volume; an iPhone's silent switch may mute it.
- The screen must stay on with the app in front. A locked phone or background tab can stop updates and sound; there are no push notifications.
- A red "Not connected" bar appears if the board has not updated for 15 seconds (a little longer when the board is empty and the screen polls slowly).
- The kitchen login renews itself while the screen is in use.

## Numbers on a ticket
Every ticket shows two numbers: the big **station number** (this station's own count for the day: Fast Food #1, #2...; Steak & Grill #1...)
and a black **Order #7** chip, the number on the customer's receipt for the whole order. Both restart at 1 every business day.
Example: today's 7th order has a steak and a shake -> Steak & Grill #1 (Order #7) and Sip & Chill #3 (Order #7).
Cancelled orders keep their numbers. Tickets older than this update have no station number and show the order number only.
The counter strip shows `#7 · Ready` with `Steak & Grill #1` underneath.

## Behaviour notes
- Tickets are saved in the same transaction as the order. Cancelling the order cancels open tickets.
- Routing: a category's own rule wins over its main category. A deal goes to the station of the deal's category.
- Remarks added on the order page appear on the ticket.
- Unfinished tickets drop off the screen after 18 hours.
- Updates are by polling, paced to save hosting requests (see `docs/KITCHEN_UPDATE_2026-12-04.md`): fast while orders are open, slower when the board is empty, and an unattended screen pauses itself. Only shops with a station poll at all.

## Hardware check before relying on it
Order a kitchen item -> it rings on the device within a few seconds -> Acknowledge -> Ready -> the counter chimes -> Served.
Cancel an order -> red alert. Switch the device's internet off -> red "Not connected" bar.
