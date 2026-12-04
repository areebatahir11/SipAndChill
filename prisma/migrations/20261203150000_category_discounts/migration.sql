-- Category discounts: PearlSolutions sets "X% off this category of this client's menu, from date A to date B" per client.
-- Additive only: one new table and one new unique index. Nothing existing changes, orders and prices are untouched.

-- A category is identified by (id, tenantId) so a discount can be tied to BOTH and the database enforces tenant isolation.
-- (id alone is already unique, so this index can never fail on existing data.)
CREATE UNIQUE INDEX "Category_id_tenantId_key" ON "Category"("id", "tenantId");

-- CreateTable
CREATE TABLE "CategoryDiscount" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "percentH" INTEGER NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CategoryDiscount_pkey" PRIMARY KEY ("id"),
    -- hundredths of a percent: 0.01% .. 90%
    CONSTRAINT "CategoryDiscount_percentH_check" CHECK ("percentH" BETWEEN 1 AND 9000),
    CONSTRAINT "CategoryDiscount_dates_check" CHECK ("endDate" >= "startDate")
);

-- CreateIndex
CREATE INDEX "CategoryDiscount_tenantId_isActive_startDate_endDate_idx" ON "CategoryDiscount"("tenantId", "isActive", "startDate", "endDate");

-- CreateIndex
CREATE INDEX "CategoryDiscount_categoryId_idx" ON "CategoryDiscount"("categoryId");

-- AddForeignKey
ALTER TABLE "CategoryDiscount" ADD CONSTRAINT "CategoryDiscount_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey: the category must belong to the SAME tenant as the discount.
ALTER TABLE "CategoryDiscount" ADD CONSTRAINT "CategoryDiscount_categoryId_tenantId_fkey" FOREIGN KEY ("categoryId", "tenantId") REFERENCES "Category"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- Lock the new table against Supabase's public REST API (the app connects as the owner and is unaffected).
ALTER TABLE "CategoryDiscount" ENABLE ROW LEVEL SECURITY;
