-- Which product was bought, kept even after its size or colour is deleted.
ALTER TABLE "OrderItem"
  ADD COLUMN "productId" TEXT,
  ADD FOREIGN KEY ("storeId", "productId") REFERENCES "Product"("storeId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- Lines whose size or colour is already gone cannot be traced and stay empty.
ALTER TABLE "OrderItem" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "Variant" NO FORCE ROW LEVEL SECURITY;
UPDATE "OrderItem" i SET "productId" = v."productId" FROM "Variant" v WHERE v."storeId" = i."storeId" AND v.id = i."variantId";
ALTER TABLE "OrderItem" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Variant" FORCE ROW LEVEL SECURITY;
