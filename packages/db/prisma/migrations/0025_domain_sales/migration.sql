-- Domain names that FashionOS buys for shops: what is sold, each order, and when a name runs out.
ALTER TABLE "PlatformSettings" ADD COLUMN "domainFeePaise" INTEGER NOT NULL DEFAULT 25000 CHECK ("domainFeePaise" >= 0);
ALTER TABLE "PlatformSettings" ADD COLUMN "domainEndings" TEXT NOT NULL DEFAULT 'com,in';
ALTER TABLE "Domain" ADD COLUMN "expiresAt" TIMESTAMP(3);

CREATE TYPE "DomainOrderStatus" AS ENUM ('CREATED', 'PAID', 'BOUGHT', 'FAILED', 'REFUNDED');
CREATE TABLE "DomainOrder" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "storeId" TEXT NOT NULL REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "hostname" TEXT NOT NULL,
  "renewal" BOOLEAN NOT NULL DEFAULT false,
  "status" "DomainOrderStatus" NOT NULL DEFAULT 'CREATED',
  "amountPaise" INTEGER NOT NULL CHECK ("amountPaise" > 0),
  "costPaise" INTEGER NOT NULL,
  "renewPaise" INTEGER NOT NULL,
  "owner" JSONB NOT NULL DEFAULT '{}',
  "providerOrderId" TEXT NOT NULL,
  "providerPaymentId" TEXT,
  "reason" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "paidAt" TIMESTAMP(3),
  "doneAt" TIMESTAMP(3)
);
CREATE UNIQUE INDEX "DomainOrder_providerOrderId_key" ON "DomainOrder"("providerOrderId");
CREATE UNIQUE INDEX "DomainOrder_providerPaymentId_key" ON "DomainOrder"("providerPaymentId");
CREATE INDEX "DomainOrder_storeId_createdAt_idx" ON "DomainOrder"("storeId", "createdAt");
CREATE INDEX "DomainOrder_status_createdAt_idx" ON "DomainOrder"("status", "createdAt");
CREATE INDEX "DomainOrder_hostname_idx" ON "DomainOrder"("hostname");
