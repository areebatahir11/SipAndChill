-- Sales Summary: keep the special (hand-typed) discount on its own. "discount" still holds the full amount, so totals are unchanged.
-- Additive: one new column with a default. The updates below fill it for old orders and touch no other column.
ALTER TABLE "Order" ADD COLUMN "specialDiscount" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- 1. Special discount only (label is just "Special" or "Special 10%"): the whole discount is special. Exact.
UPDATE "Order" SET "specialDiscount" = "discount"
WHERE "specialDiscount" = 0 AND "discount" > 0
  AND "discountLabel" ~ '^Special( [0-9]+(\.[0-9]{1,2})?%)?$';

-- 2. Menu offer + special: take the amount written in the activity log when the discount was given. Exact.
UPDATE "Order" o SET "specialDiscount" = l.amount
FROM (
  SELECT "tenantId", "entityId", SUM(("metadata"->>'specialDiscount')::numeric) AS amount
  FROM "AuditLog"
  WHERE "entity" = 'Order' AND "action" IN ('order.created', 'order.payment_recorded') AND "metadata"->>'specialDiscount' IS NOT NULL
  GROUP BY "tenantId", "entityId"
) l
WHERE o."id" = l."entityId" AND o."tenantId" = l."tenantId"
  AND o."specialDiscount" = 0 AND l.amount > 0 AND l.amount <= o."discount"
  AND o."discountLabel" ~ ' \+ Special( [0-9]+(\.[0-9]{1,2})?%)?$';

-- 3. No log entry, but the label has the percentage: work it out from the saved total (can differ by 1 paisa).
UPDATE "Order" o SET "specialDiscount" = p.amount
FROM (
  SELECT "id", ROUND("total" * pct / (100 - pct), 2) AS amount
  FROM (
    SELECT "id", "total", substring("discountLabel" FROM ' \+ Special ([0-9]+(?:\.[0-9]{1,2})?)%$')::numeric AS pct
    FROM "Order" WHERE "specialDiscount" = 0 AND "discount" > 0
  ) x
  WHERE pct > 0 AND pct <= 50
) p
WHERE o."id" = p."id" AND p.amount <= o."discount";
