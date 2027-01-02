-- Adding sizes worked out the product's lowest price again for every row. Now once for all rows added together.
-- Changes and deletions stay as they were: they touch few rows, and must not run when only the stock changes.
CREATE FUNCTION refresh_min_price_added() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "Product" p SET "minPricePaise" = m.low
    FROM (
      SELECT v."storeId", v."productId", COALESCE(MIN(v."pricePaise") FILTER (WHERE v."isActive"), 0) AS low
      FROM "Variant" v
      WHERE (v."storeId", v."productId") IN (SELECT DISTINCT a."storeId", a."productId" FROM added a)
      GROUP BY v."storeId", v."productId"
    ) m
    WHERE p."storeId" = m."storeId" AND p.id = m."productId" AND p."minPricePaise" IS DISTINCT FROM m.low;
  RETURN NULL;
END
$$;

DROP TRIGGER "Variant_min_price" ON "Variant";
CREATE TRIGGER "Variant_min_price" AFTER DELETE OR UPDATE OF "pricePaise", "isActive" ON "Variant"
  FOR EACH ROW EXECUTE FUNCTION refresh_min_price();
CREATE TRIGGER "Variant_min_price_added" AFTER INSERT ON "Variant"
  REFERENCING NEW TABLE AS added FOR EACH STATEMENT EXECUTE FUNCTION refresh_min_price_added();
