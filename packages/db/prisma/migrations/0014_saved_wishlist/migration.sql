-- Product ids a signed-in shopper saved, newest first, so they are there on every device.
ALTER TABLE "ShopperAccount" ADD COLUMN "wishlist" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
