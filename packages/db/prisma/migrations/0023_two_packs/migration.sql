-- Two packs: Starter and Growth. Shops on the old founding plan paid the same as Starter, so they move there.
UPDATE "Plan" SET "pricePaise" = 49900, "isPublic" = true, "limits" = "limits" || '{"staffLogins": 2, "themes": -1}' WHERE "code" = 'starter';
UPDATE "Plan" SET "pricePaise" = 99900, "isPublic" = true, "limits" = "limits" || '{"staffLogins": 5, "fullReports": true}' WHERE "code" = 'growth';
UPDATE "Plan" SET "isPublic" = false WHERE "code" IN ('founding', 'pro');
UPDATE "Store" SET "planId" = (SELECT "id" FROM "Plan" WHERE "code" = 'starter')
  WHERE "planId" = (SELECT "id" FROM "Plan" WHERE "code" = 'founding') AND EXISTS (SELECT 1 FROM "Plan" WHERE "code" = 'starter');

-- Which pack was paid for. No months means moving up for the time already paid.
ALTER TABLE "PlanPayment" ADD COLUMN "planId" TEXT REFERENCES "Plan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PlanPayment" DROP CONSTRAINT "PlanPayment_months_check";
ALTER TABLE "PlanPayment" ADD CONSTRAINT "PlanPayment_months_check" CHECK ("months" BETWEEN 0 AND 12);
