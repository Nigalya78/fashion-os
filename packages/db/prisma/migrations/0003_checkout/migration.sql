ALTER TABLE "Store" ADD COLUMN "shipping" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "Order" ADD COLUMN "checkoutKey" TEXT;
CREATE UNIQUE INDEX "Order_storeId_checkoutKey_key" ON "Order"("storeId", "checkoutKey");
