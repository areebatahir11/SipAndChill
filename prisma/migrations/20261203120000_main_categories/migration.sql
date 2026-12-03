-- Main categories: the optional top level of a menu (Cafe, Fast Food, Desi Food...), owned by each business.
-- Additive only: one new table and one nullable column. Existing menus keep working until a business creates one.

-- CreateTable
CREATE TABLE "MainCategory" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "icon" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MainCategory_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "Category" ADD COLUMN "mainCategoryId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "MainCategory_tenantId_name_key" ON "MainCategory"("tenantId", "name");

-- CreateIndex
CREATE INDEX "Category_mainCategoryId_idx" ON "Category"("mainCategoryId");

-- AddForeignKey
ALTER TABLE "MainCategory" ADD CONSTRAINT "MainCategory_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_mainCategoryId_fkey" FOREIGN KEY ("mainCategoryId") REFERENCES "MainCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Lock the new table against Supabase's public REST API (the app connects as the owner and is unaffected).
ALTER TABLE "MainCategory" ENABLE ROW LEVEL SECURITY;
