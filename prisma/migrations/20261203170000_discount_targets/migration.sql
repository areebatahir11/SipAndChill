-- Discount targets: a discount may now cover ONE category (as before), a whole MAIN category (Cafe, Fast Food...), or the whole menu.
--   categoryId set      -> that category
--   mainCategoryId set  -> every category under that main category
--   both null           -> every item of the business
-- Additive and safe on existing rows: they all keep their categoryId.

CREATE UNIQUE INDEX "MainCategory_id_tenantId_key" ON "MainCategory"("id", "tenantId");

ALTER TABLE "CategoryDiscount" ALTER COLUMN "categoryId" DROP NOT NULL;
ALTER TABLE "CategoryDiscount" ADD COLUMN "mainCategoryId" TEXT;

-- A discount has at most one target.
ALTER TABLE "CategoryDiscount" ADD CONSTRAINT "CategoryDiscount_one_target_check" CHECK ("categoryId" IS NULL OR "mainCategoryId" IS NULL);

CREATE INDEX "CategoryDiscount_mainCategoryId_idx" ON "CategoryDiscount"("mainCategoryId");

-- The main category must belong to the SAME tenant as the discount (the database refuses anything else).
ALTER TABLE "CategoryDiscount" ADD CONSTRAINT "CategoryDiscount_mainCategoryId_tenantId_fkey" FOREIGN KEY ("mainCategoryId", "tenantId") REFERENCES "MainCategory"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;
