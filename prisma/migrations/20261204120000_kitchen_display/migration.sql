-- Kitchen Display (KDS). Additive only: no existing column is changed or removed, and no existing business changes
-- until it creates a kitchen station. Safe to apply BEFORE the new code is deployed (the old code ignores all of it).

CREATE UNIQUE INDEX "Membership_id_tenantId_key" ON "Membership"("id", "tenantId");

CREATE TABLE "KitchenStation" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "warnAfterMin" INTEGER NOT NULL DEFAULT 5,
    "lateAfterMin" INTEGER NOT NULL DEFAULT 10,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "KitchenStation_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "KitchenStation_minutes_check" CHECK ("warnAfterMin" >= 1 AND "lateAfterMin" > "warnAfterMin")
);

CREATE TABLE "KitchenRoute" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "stationId" TEXT NOT NULL,
    "mainCategoryId" TEXT,
    "categoryId" TEXT,
    CONSTRAINT "KitchenRoute_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "KitchenRoute_one_target_check" CHECK (("mainCategoryId" IS NULL) <> ("categoryId" IS NULL))
);

CREATE TABLE "KitchenStationStaff" (
    "stationId" TEXT NOT NULL,
    "membershipId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    CONSTRAINT "KitchenStationStaff_pkey" PRIMARY KEY ("stationId","membershipId")
);

CREATE TABLE "KitchenTicket" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "stationId" TEXT,
    "stationName" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "otherItems" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acceptedAt" TIMESTAMP(3),
    "readyAt" TIMESTAMP(3),
    "servedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "cancelSeenAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "KitchenTicket_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "KitchenTicket_status_check" CHECK ("status" IN ('NEW','PREPARING','READY','SERVED','CANCELLED'))
);

CREATE TABLE "KitchenTicketItem" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "details" TEXT,
    "quantity" INTEGER NOT NULL,
    CONSTRAINT "KitchenTicketItem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "KitchenStation_tenantId_name_key" ON "KitchenStation"("tenantId", "name");
CREATE UNIQUE INDEX "KitchenStation_id_tenantId_key" ON "KitchenStation"("id", "tenantId");
CREATE UNIQUE INDEX "KitchenRoute_mainCategoryId_tenantId_key" ON "KitchenRoute"("mainCategoryId", "tenantId");
CREATE UNIQUE INDEX "KitchenRoute_categoryId_tenantId_key" ON "KitchenRoute"("categoryId", "tenantId");
CREATE INDEX "KitchenRoute_tenantId_idx" ON "KitchenRoute"("tenantId");
CREATE INDEX "KitchenRoute_stationId_idx" ON "KitchenRoute"("stationId");
CREATE INDEX "KitchenStationStaff_membershipId_idx" ON "KitchenStationStaff"("membershipId");
CREATE UNIQUE INDEX "KitchenTicket_orderId_stationId_key" ON "KitchenTicket"("orderId", "stationId");
CREATE INDEX "KitchenTicket_tenantId_status_createdAt_idx" ON "KitchenTicket"("tenantId", "status", "createdAt");
CREATE INDEX "KitchenTicket_tenantId_createdAt_idx" ON "KitchenTicket"("tenantId", "createdAt");
CREATE INDEX "KitchenTicket_stationId_idx" ON "KitchenTicket"("stationId");
CREATE INDEX "KitchenTicketItem_ticketId_idx" ON "KitchenTicketItem"("ticketId");

ALTER TABLE "KitchenStation" ADD CONSTRAINT "KitchenStation_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "KitchenRoute" ADD CONSTRAINT "KitchenRoute_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "KitchenRoute" ADD CONSTRAINT "KitchenRoute_stationId_tenantId_fkey" FOREIGN KEY ("stationId", "tenantId") REFERENCES "KitchenStation"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "KitchenRoute" ADD CONSTRAINT "KitchenRoute_mainCategoryId_tenantId_fkey" FOREIGN KEY ("mainCategoryId", "tenantId") REFERENCES "MainCategory"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "KitchenRoute" ADD CONSTRAINT "KitchenRoute_categoryId_tenantId_fkey" FOREIGN KEY ("categoryId", "tenantId") REFERENCES "Category"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "KitchenStationStaff" ADD CONSTRAINT "KitchenStationStaff_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "KitchenStationStaff" ADD CONSTRAINT "KitchenStationStaff_stationId_tenantId_fkey" FOREIGN KEY ("stationId", "tenantId") REFERENCES "KitchenStation"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "KitchenStationStaff" ADD CONSTRAINT "KitchenStationStaff_membershipId_tenantId_fkey" FOREIGN KEY ("membershipId", "tenantId") REFERENCES "Membership"("id", "tenantId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "KitchenTicket" ADD CONSTRAINT "KitchenTicket_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "KitchenTicket" ADD CONSTRAINT "KitchenTicket_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "KitchenTicket" ADD CONSTRAINT "KitchenTicket_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "KitchenStation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "KitchenTicketItem" ADD CONSTRAINT "KitchenTicketItem_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "KitchenTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Supabase: lock the new tables against the auto-generated REST API (same rule as prisma/supabase-rls.sql).
ALTER TABLE "KitchenStation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "KitchenRoute" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "KitchenStationStaff" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "KitchenTicket" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "KitchenTicketItem" ENABLE ROW LEVEL SECURITY;

-- Permissions and the Kitchen Staff role, so the live database needs no separate seed run.
-- (On an empty database the other roles do not exist yet; `npm run db:seed` creates them with the same permissions.)
INSERT INTO "Permission" ("id", "code", "module", "description") VALUES
  ('perm_kitchen_view', 'kitchen.view', 'Kitchen', 'See live kitchen order status'),
  ('perm_kitchen_prepare', 'kitchen.prepare', 'Kitchen', 'Acknowledge kitchen orders and mark them ready or served (Kitchen Staff)'),
  ('perm_kitchen_serve', 'kitchen.serve', 'Kitchen', 'Mark kitchen orders as served from the counter (Cashier)'),
  ('perm_kitchen_manage', 'kitchen.manage', 'Kitchen', 'Set up kitchen stations and choose who works at them')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "Role" ("id", "code", "name", "description", "rank", "isSystem") VALUES
  ('role_kitchen_staff', 'KITCHEN_STAFF', 'Kitchen Staff', 'Works the kitchen screen: sees new orders for their station, acknowledges them and marks them ready or served. No prices, sales or stock.', 30, true)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM (VALUES
  ('OWNER', 'kitchen.view'), ('OWNER', 'kitchen.manage'),
  ('MANAGER', 'kitchen.view'), ('MANAGER', 'kitchen.manage'),
  ('CASHIER', 'kitchen.view'), ('CASHIER', 'kitchen.serve'),
  ('KITCHEN_STAFF', 'kitchen.view'), ('KITCHEN_STAFF', 'kitchen.prepare')
) AS g("role", "permission")
JOIN "Role" r ON r."code" = g."role"
JOIN "Permission" p ON p."code" = g."permission"
ON CONFLICT DO NOTHING;
