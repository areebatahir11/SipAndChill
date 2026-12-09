-- Kitchen Display: a per-station number that restarts at 1 every business day (Asia/Karachi), e.g. "Steak & Grill #1".
-- The order's own daily number (Order.dailyNo, the one on the receipt) is NOT touched: the ticket shows both.
-- Additive: two nullable columns + one index on KitchenTicket. Safe to apply BEFORE the new code is deployed
-- (the old code never writes these columns, and NULLs do not collide in the unique index).

ALTER TABLE "KitchenTicket" ADD COLUMN "businessDate" DATE;
ALTER TABLE "KitchenTicket" ADD COLUMN "stationNo" INTEGER;

-- Backfill existing tickets: same business day as their order, numbered 1,2,3... per station in the order they were taken.
UPDATE "KitchenTicket" t
SET "businessDate" = r."businessDate", "stationNo" = r.rn
FROM (
  SELECT kt."id", o."businessDate",
         CASE WHEN kt."stationId" IS NULL THEN NULL
              ELSE ROW_NUMBER() OVER (PARTITION BY kt."stationId", o."businessDate" ORDER BY o."dailyNo")::int
         END AS rn
  FROM "KitchenTicket" kt
  JOIN "Order" o ON o."id" = kt."orderId"
) r
WHERE t."id" = r."id";

ALTER TABLE "KitchenTicket" ADD CONSTRAINT "KitchenTicket_stationNo_positive" CHECK ("stationNo" IS NULL OR "stationNo" >= 1);

-- One number per station per day: a double-assignment is impossible even if two orders ever raced.
CREATE UNIQUE INDEX "KitchenTicket_stationId_businessDate_stationNo_key" ON "KitchenTicket"("stationId", "businessDate", "stationNo");
