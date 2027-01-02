-- Read-only. Orders that had a special discount which could not be separated (shown as "Menu discount" on the Sales Summary).
-- No rows = every old order was separated.
SELECT "tenantId", "id", "businessDate", "dailyNo", "discount", "discountLabel"
FROM "Order"
WHERE "specialDiscount" = 0 AND "discountLabel" ~ '(^| \+ )Special( [0-9]+(\.[0-9]{1,2})?%)?$'
ORDER BY "businessDate", "dailyNo";
