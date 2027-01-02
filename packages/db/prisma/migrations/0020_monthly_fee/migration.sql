-- The monthly fee shops pay FashionOS.
ALTER TABLE "Store" ADD COLUMN "paidUntil" TIMESTAMP(3);
CREATE INDEX "Store_paidUntil_idx" ON "Store"("paidUntil");

CREATE TABLE "PlanPayment" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "storeId" TEXT NOT NULL REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "months" INTEGER NOT NULL CHECK ("months" BETWEEN 1 AND 12),
  "amountPaise" INTEGER NOT NULL CHECK ("amountPaise" >= 0),
  "status" "PaymentStatus" NOT NULL DEFAULT 'CREATED',
  "providerOrderId" TEXT,
  "providerPaymentId" TEXT,
  "note" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "paidAt" TIMESTAMP(3),
  "fromDate" TIMESTAMP(3),
  "untilDate" TIMESTAMP(3)
);
CREATE UNIQUE INDEX "PlanPayment_providerOrderId_key" ON "PlanPayment"("providerOrderId");
CREATE UNIQUE INDEX "PlanPayment_providerPaymentId_key" ON "PlanPayment"("providerPaymentId");
CREATE INDEX "PlanPayment_storeId_createdAt_idx" ON "PlanPayment"("storeId", "createdAt");
CREATE INDEX "PlanPayment_status_createdAt_idx" ON "PlanPayment"("status", "createdAt");
