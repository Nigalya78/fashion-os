-- Shop details shown to shoppers, and staff invite links.
ALTER TABLE "Store" ADD COLUMN "profile" JSONB NOT NULL DEFAULT '{}';

-- A platform table, like Membership: it is read before anyone belongs to the shop.
-- Only a hash of the link's secret is kept.
CREATE TABLE "Invite" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "storeId" TEXT NOT NULL REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "tokenHash" TEXT NOT NULL,
  "role" "Role" NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "Invite_tokenHash_key" ON "Invite"("tokenHash");
CREATE INDEX "Invite_storeId_idx" ON "Invite"("storeId");

-- A seller's own variant type beside size and colour, such as "Blouse".
ALTER TABLE "Product" ADD COLUMN "optionName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Variant" ADD COLUMN "extra" TEXT NOT NULL DEFAULT '';
-- Unticked combinations are kept, but shoppers never see them.
ALTER TABLE "Variant" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;

-- The lowest price on sale, so listings can be sorted and filtered by price using an index.
ALTER TABLE "Product" ADD COLUMN "minPricePaise" INTEGER NOT NULL DEFAULT 0;
CREATE INDEX "Product_storeId_status_minPricePaise_id_idx" ON "Product"("storeId", "status", "minPricePaise", "id");

CREATE FUNCTION refresh_min_price() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  target TEXT := CASE WHEN TG_OP = 'DELETE' THEN OLD."productId" ELSE NEW."productId" END;
BEGIN
  UPDATE "Product" p
    SET "minPricePaise" = COALESCE((SELECT MIN(v."pricePaise") FROM "Variant" v WHERE v."productId" = target AND v."isActive"), 0)
    WHERE p.id = target;
  RETURN NULL;
END
$$;
CREATE TRIGGER "Variant_min_price" AFTER INSERT OR DELETE OR UPDATE OF "pricePaise", "isActive" ON "Variant"
  FOR EACH ROW EXECUTE FUNCTION refresh_min_price();

-- Fill in the shops that already exist. Row-level security is lifted only for this statement.
ALTER TABLE "Product" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "Variant" NO FORCE ROW LEVEL SECURITY;
UPDATE "Product" p SET "minPricePaise" = COALESCE((SELECT MIN(v."pricePaise") FROM "Variant" v WHERE v."productId" = p.id), 0);
ALTER TABLE "Product" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Variant" FORCE ROW LEVEL SECURITY;

-- One photo can show several variants. An empty list means it shows for all of them.
ALTER TABLE "ProductImage" ADD COLUMN "variants" TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE "ProductImage" NO FORCE ROW LEVEL SECURITY;
UPDATE "ProductImage" SET "variants" = ARRAY["colour"] WHERE "colour" <> '';
ALTER TABLE "ProductImage" FORCE ROW LEVEL SECURITY;
ALTER TABLE "ProductImage" DROP COLUMN "colour";
