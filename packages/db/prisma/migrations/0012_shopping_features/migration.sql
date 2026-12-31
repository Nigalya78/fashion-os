-- Shopper accounts, returns, courier tracking, reviews and contact messages.

-- A shopper's account with one shop. The phone number is not verified, so an account
-- only ever shows orders placed or claimed while signed in, never by matching the number.
CREATE TABLE "ShopperAccount" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "storeId" TEXT NOT NULL REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "name" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "address" JSONB NOT NULL DEFAULT '{}',
  "resetHash" TEXT,
  "resetExpiresAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "ShopperAccount_storeId_id_key" ON "ShopperAccount"("storeId", "id");
CREATE UNIQUE INDEX "ShopperAccount_storeId_phone_key" ON "ShopperAccount"("storeId", "phone");
CREATE UNIQUE INDEX "ShopperAccount_storeId_resetHash_key" ON "ShopperAccount"("storeId", "resetHash");

-- Only a hash of the cookie's secret is kept.
CREATE TABLE "ShopperSession" (
  "tokenHash" TEXT NOT NULL PRIMARY KEY,
  "storeId" TEXT NOT NULL REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "accountId" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  FOREIGN KEY ("storeId", "accountId") REFERENCES "ShopperAccount"("storeId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ShopperSession_storeId_accountId_idx" ON "ShopperSession"("storeId", "accountId");

ALTER TABLE "Order"
  ADD COLUMN "accountId" TEXT,
  ADD COLUMN "courier" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "trackingCode" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "returnStatus" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "returnReason" TEXT NOT NULL DEFAULT '',
  ADD FOREIGN KEY ("storeId", "accountId") REFERENCES "ShopperAccount"("storeId", "id") ON DELETE NO ACTION ON UPDATE CASCADE,
  ADD CONSTRAINT "Order_returnStatus_known" CHECK ("returnStatus" IN ('', 'REQUESTED', 'APPROVED', 'DECLINED', 'RETURNED'));
CREATE INDEX "Order_storeId_accountId_number_idx" ON "Order"("storeId", "accountId", "number");

CREATE TYPE "ReviewStatus" AS ENUM ('PENDING', 'PUBLISHED', 'HIDDEN');

-- Only for something the shopper received: one review for each product in an order.
CREATE TABLE "Review" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "storeId" TEXT NOT NULL REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "productId" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "rating" INTEGER NOT NULL CHECK ("rating" BETWEEN 1 AND 5),
  "text" TEXT NOT NULL DEFAULT '',
  "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("storeId", "productId") REFERENCES "Product"("storeId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("storeId", "orderId") REFERENCES "Order"("storeId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Review_storeId_orderId_productId_key" ON "Review"("storeId", "orderId", "productId");
CREATE INDEX "Review_storeId_productId_status_createdAt_idx" ON "Review"("storeId", "productId", "status", "createdAt");
CREATE INDEX "Review_storeId_status_createdAt_idx" ON "Review"("storeId", "status", "createdAt");

CREATE TABLE "ContactMessage" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "storeId" TEXT NOT NULL REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "name" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "isDone" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ContactMessage_storeId_isDone_createdAt_idx" ON "ContactMessage"("storeId", "isDone", "createdAt");

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['ShopperAccount', 'ShopperSession', 'Review', 'ContactMessage']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY store_isolation ON %I
         USING ("storeId" = current_setting(''app.store_id'', true))
         WITH CHECK ("storeId" = current_setting(''app.store_id'', true))', t);
  END LOOP;
END
$$;
