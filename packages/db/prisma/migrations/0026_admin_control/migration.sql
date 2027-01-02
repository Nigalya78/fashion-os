-- More that FashionOS staff can do: take a product off sale, send a plan payment back, and offer a new plan.
ALTER TABLE "Product" ADD COLUMN "blockedReason" TEXT NOT NULL DEFAULT '';
-- Whatever changes a product later, it cannot come back on sale while staff hold it.
ALTER TABLE "Product" ADD CONSTRAINT "Product_blocked_not_on_sale" CHECK ("blockedReason" = '' OR "status" <> 'ACTIVE');

ALTER TYPE "PaymentStatus" ADD VALUE 'REFUNDED';

CREATE FUNCTION admin_create_plan(actor TEXT, plan TEXT, new_code TEXT, new_name TEXT, new_price INTEGER, new_limits JSONB, new_public BOOLEAN)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM require_platform_admin(actor);
  INSERT INTO "Plan" ("id", "code", "name", "pricePaise", "limits", "isPublic") VALUES (plan, new_code, new_name, new_price, new_limits, new_public);
END
$$;
REVOKE ALL ON FUNCTION admin_create_plan(TEXT, TEXT, TEXT, TEXT, INTEGER, JSONB, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_create_plan(TEXT, TEXT, TEXT, TEXT, INTEGER, JSONB, BOOLEAN) TO app_user;
