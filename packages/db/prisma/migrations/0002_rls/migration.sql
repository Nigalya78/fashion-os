-- Row-level security and data checks. Every new shop-owned table must be added here
-- (in a new migration); test/isolation.test.ts fails if one is missed.

-- The application role: owns nothing and cannot bypass RLS. Login and password are
-- set separately (src/setup-role.ts) so no secret lives in a migration.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user;

-- Plans are changed by the owner role (or a later, audited admin action), the audit
-- log is append-only, and nobody can make themselves a platform admin from the app.
REVOKE INSERT, UPDATE, DELETE ON "Plan" FROM app_user;
REVOKE UPDATE, DELETE ON "AuditLog" FROM app_user;
DO $$
BEGIN
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
    REVOKE ALL ON _prisma_migrations FROM app_user;
  END IF;
END
$$;

CREATE FUNCTION guard_platform_admin() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user = 'app_user' AND (
    (TG_OP = 'INSERT' AND NEW."isPlatformAdmin") OR
    (TG_OP = 'UPDATE' AND NEW."isPlatformAdmin" IS DISTINCT FROM OLD."isPlatformAdmin")
  ) THEN
    RAISE EXCEPTION 'platform admin can only be granted by the owner role';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "User_guard_platform_admin" BEFORE INSERT OR UPDATE ON "User"
  FOR EACH ROW EXECUTE FUNCTION guard_platform_admin();

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'Category', 'Collection', 'CollectionProduct', 'Product', 'Variant', 'ProductImage',
    'Page', 'PageVersion', 'Menu',
    'Customer', 'Coupon', 'Order', 'OrderItem', 'Payment', 'PaymentAccount'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY store_isolation ON %I
         USING ("storeId" = current_setting(''app.store_id'', true))
         WITH CHECK ("storeId" = current_setting(''app.store_id'', true))', t);
  END LOOP;
END
$$;

ALTER TABLE "Variant" ADD CONSTRAINT "Variant_stock_nonnegative" CHECK (stock >= 0);
ALTER TABLE "Variant" ADD CONSTRAINT "Variant_price_nonnegative" CHECK ("pricePaise" >= 0);
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_quantity_positive" CHECK (quantity > 0);
ALTER TABLE "Order" ADD CONSTRAINT "Order_total_nonnegative" CHECK ("totalPaise" >= 0);
