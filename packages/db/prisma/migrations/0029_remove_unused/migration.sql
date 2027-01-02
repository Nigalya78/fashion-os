-- Nothing reads or writes these any more. Put the new version online before running this: the one before it still writes to "Page".
DROP TABLE "CollectionProduct";
DROP TABLE "Collection";
DROP TABLE "PageVersion";
DROP TABLE "Page";
DROP TABLE "Menu";
DROP TABLE "WebhookEvent";
ALTER TABLE "PlatformSettings" DROP COLUMN "notice";
UPDATE "Plan" SET "limits" = "limits" - ARRAY['themes', 'allPages', 'versionHistory', 'whatsapp'];
-- Paying to a shop's own UPI ID is no longer offered.
ALTER TABLE "Order" DROP COLUMN "paymentRef";
UPDATE "Store" SET "payment" = "payment" - ARRAY['upiId', 'upiName'];
