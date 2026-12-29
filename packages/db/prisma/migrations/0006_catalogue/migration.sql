-- Category descriptions and visibility, size charts, MRP and colour swatches.
ALTER TABLE "Category" ADD COLUMN "description" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "isVisible" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Product" ADD COLUMN "sizeChart" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "Variant" ADD COLUMN "mrpPaise" INTEGER,
  ADD COLUMN "colourHex" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Variant" ADD CONSTRAINT "Variant_mrp_nonnegative" CHECK ("mrpPaise" >= 0);
