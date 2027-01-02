-- Money sent back for an order paid online. The amount is written before asking, the reference once it is done.
ALTER TABLE "Order" ADD COLUMN "refundPaise" INTEGER NOT NULL DEFAULT 0, ADD COLUMN "refundRef" TEXT NOT NULL DEFAULT '';
