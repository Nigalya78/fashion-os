-- New shops open with their first payment. Shops that are open already stay as they are.
ALTER TABLE "Store" ADD COLUMN "opensOnPayment" BOOLEAN NOT NULL DEFAULT false;
