-- What Razorpay last said about a refund: '', 'pending', 'processed' or 'failed'.
ALTER TABLE "Order" ADD COLUMN "refundStatus" TEXT NOT NULL DEFAULT '';
UPDATE "Order" SET "refundStatus" = 'pending' WHERE "refundRef" <> '';
-- When an unpaid payment was asked about for the last time.
ALTER TABLE "Payment" ADD COLUMN "closedAt" TIMESTAMP(3);
