-- What the seller puts on their home page: banners, announcement and sections.
ALTER TABLE "Store" ADD COLUMN "home" JSONB NOT NULL DEFAULT '{}';
