-- Adds the category and variant limits to existing plans. Values already set on a plan win.
UPDATE "Plan" SET "limits" = jsonb_build_object(
  'categories', CASE "code" WHEN 'growth' THEN 100 WHEN 'pro' THEN 200 ELSE 50 END,
  'variantsPerProduct', CASE "code" WHEN 'growth' THEN 200 WHEN 'pro' THEN 300 ELSE 100 END
) || "limits";
