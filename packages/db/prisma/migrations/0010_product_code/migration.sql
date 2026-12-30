-- One code per product, the one printed on tags and typed into search.
ALTER TABLE "Product" ADD COLUMN "code" TEXT NOT NULL DEFAULT '';

-- Number the products that already exist, shop by shop. RLS is lifted only for this statement.
ALTER TABLE "Product" NO FORCE ROW LEVEL SECURITY;
UPDATE "Product" p SET "code" = 'P' || n.number
  FROM (SELECT id, 1000 + row_number() OVER (PARTITION BY "storeId" ORDER BY "createdAt", id) AS number FROM "Product") n
  WHERE p.id = n.id;
ALTER TABLE "Product" FORCE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX "Product_storeId_code_key" ON "Product"("storeId", "code") WHERE "code" <> '';
