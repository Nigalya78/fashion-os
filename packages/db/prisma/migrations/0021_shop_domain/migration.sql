-- The shop's own domain name once it works, kept here so every page knows it without another lookup.
ALTER TABLE "Store" ADD COLUMN "domain" TEXT NOT NULL DEFAULT '';
UPDATE "Store" s SET "domain" = d."hostname" FROM "Domain" d WHERE d."storeId" = s."id" AND d."status" = 'VERIFIED';
