-- What FashionOS staff manage for the whole platform: support details, a notice to sellers, and sellers' questions.
CREATE TABLE "PlatformSettings" (
  "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'main' CHECK ("id" = 'main'),
  "supportPhone" TEXT NOT NULL DEFAULT '',
  "supportEmail" TEXT NOT NULL DEFAULT '',
  "notice" TEXT NOT NULL DEFAULT '',
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "HelpRequest" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "storeId" TEXT NOT NULL REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "userId" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "question" TEXT NOT NULL,
  "answer" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "answeredAt" TIMESTAMP(3)
);
CREATE INDEX "HelpRequest_storeId_createdAt_idx" ON "HelpRequest"("storeId", "createdAt");
CREATE INDEX "HelpRequest_answeredAt_createdAt_idx" ON "HelpRequest"("answeredAt", "createdAt");

-- The app still cannot write to "Plan" or make anybody an admin by itself. These two functions can,
-- and only for an admin who has two-step login on.
CREATE FUNCTION require_platform_admin(actor TEXT) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "User" WHERE "id" = actor AND "isPlatformAdmin" AND "twoFactorEnabled") THEN
    RAISE EXCEPTION 'only a platform admin can do this';
  END IF;
END
$$;

CREATE FUNCTION admin_save_plan(actor TEXT, plan TEXT, new_name TEXT, new_price INTEGER, new_limits JSONB, new_public BOOLEAN)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM require_platform_admin(actor);
  UPDATE "Plan" SET "name" = new_name, "pricePaise" = new_price, "limits" = "limits" || new_limits, "isPublic" = new_public WHERE "id" = plan;
END
$$;

CREATE FUNCTION admin_set_admin(actor TEXT, person TEXT, allowed BOOLEAN)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM require_platform_admin(actor);
  IF actor = person THEN RAISE EXCEPTION 'nobody can change their own access'; END IF;
  UPDATE "User" SET "isPlatformAdmin" = allowed, "updatedAt" = now() AT TIME ZONE 'UTC' WHERE "id" = person;
END
$$;

REVOKE ALL ON FUNCTION require_platform_admin(TEXT), admin_save_plan(TEXT, TEXT, TEXT, INTEGER, JSONB, BOOLEAN), admin_set_admin(TEXT, TEXT, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_save_plan(TEXT, TEXT, TEXT, INTEGER, JSONB, BOOLEAN), admin_set_admin(TEXT, TEXT, BOOLEAN) TO app_user;
