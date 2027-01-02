-- How much room each shop's photos take, so a plan can limit it.
CREATE TABLE "StoredPhoto" (
  "key" TEXT NOT NULL PRIMARY KEY,
  "storeId" TEXT NOT NULL REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "bytes" INTEGER NOT NULL CHECK ("bytes" >= 0),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- Holds the size too, so a shop's total is added up from the index alone.
CREATE INDEX "StoredPhoto_storeId_bytes_idx" ON "StoredPhoto"("storeId", "bytes");

-- Photos saved before this was counted: their real size is not known here, so a usual one is written down.
ALTER TABLE "ProductImage" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "Category" NO FORCE ROW LEVEL SECURITY;
INSERT INTO "StoredPhoto" ("key", "storeId", "bytes")
  SELECT found."key", found."storeId", 250000 FROM (
    SELECT "key", "storeId" FROM "ProductImage"
    UNION SELECT "imageKey", "storeId" FROM "Category"
    UNION SELECT "profile"->>'logoKey', "id" FROM "Store"
    UNION SELECT "profile"->>'bannerKey', "id" FROM "Store"
    UNION SELECT b->>'imageKey', s."id" FROM "Store" s,
      jsonb_array_elements(CASE WHEN jsonb_typeof(s."home"->'banners') = 'array' THEN s."home"->'banners' ELSE '[]' END) b
  ) found
  WHERE found."key" <> ''
  ON CONFLICT DO NOTHING;
ALTER TABLE "ProductImage" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Category" FORCE ROW LEVEL SECURITY;

ALTER TABLE "StoredPhoto" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StoredPhoto" FORCE ROW LEVEL SECURITY;
CREATE POLICY store_isolation ON "StoredPhoto"
  USING ("storeId" = current_setting('app.store_id', true))
  WITH CHECK ("storeId" = current_setting('app.store_id', true));

-- Plans that already exist get their room. 1024 MB is 1 GB.
UPDATE "Plan" SET "limits" = "limits" || jsonb_build_object('photoMb', CASE "code" WHEN 'growth' THEN 5120 WHEN 'pro' THEN 20480 ELSE 1024 END)
  WHERE NOT "limits" ? 'photoMb';
