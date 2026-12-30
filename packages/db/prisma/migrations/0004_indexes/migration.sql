-- Indexes for the queries each page runs, so they stay fast as shops grow.
CREATE INDEX "Store_planId_idx" ON "Store"("planId");
CREATE INDEX "Product_storeId_createdAt_id_idx" ON "Product"("storeId", "createdAt", "id");
CREATE INDEX "Product_storeId_categoryId_status_createdAt_idx" ON "Product"("storeId", "categoryId", "status", "createdAt");
CREATE INDEX "Order_storeId_customerId_createdAt_idx" ON "Order"("storeId", "customerId", "createdAt");
CREATE INDEX "OrderItem_storeId_variantId_idx" ON "OrderItem"("storeId", "variantId");
