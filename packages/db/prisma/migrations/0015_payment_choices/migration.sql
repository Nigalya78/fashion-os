-- How a shop takes payment, and UPI orders the seller confirms by hand.
ALTER TYPE "PaymentMethod" ADD VALUE 'UPI';
ALTER TABLE "Store" ADD COLUMN "payment" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "Order" ADD COLUMN "paymentRef" TEXT NOT NULL DEFAULT '', ADD COLUMN "paidAt" TIMESTAMP(3);
