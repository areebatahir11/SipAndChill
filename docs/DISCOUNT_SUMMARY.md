# Discounts on the Sales Summary

## What changes
- New column `Order.specialDiscount`. `Order.discount` still holds the full discount (menu + special), so totals do not change.
- New "Discounts given" card on Sales Summary. It shows only when the period has a discount.

## Deploy, in this order
1. Back up the database.
2. `npx prisma migrate deploy` (with `DIRECT_URL` pointing at the live database). Adds the column and fills old orders.
   The old app keeps working after this step.
3. Deploy the new code. Never deploy the code before step 2: orders and Sales Summary would fail.
4. Right after it is live, run `prisma/backfill-special-discount.sql` once (Supabase: SQL Editor).
5. Run `prisma/check-special-discount.sql`. It only reads. Any row is an old order that could not be separated;
   its discount is shown under "Menu discount". Totals are still correct.
