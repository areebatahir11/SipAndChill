-- Order remarks: an optional free-text note (max 300 characters, enforced by the app) kept with the order.
-- Additive and nullable: existing orders simply have no remarks, nothing is rewritten.
-- AlterTable
ALTER TABLE "Order" ADD COLUMN "remarks" TEXT;
