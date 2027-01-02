-- The last step of an order that was told by email, so nobody is told twice.
ALTER TABLE "Order" ADD COLUMN "mailedStatus" TEXT NOT NULL DEFAULT '';
