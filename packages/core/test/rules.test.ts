import { describe, expect, it } from "vitest";
import { formatPaise } from "../src/money";
import { parseHost } from "../src/host";
import { can, hasRoom } from "../src/plans";
import { storeSlugSchema } from "../src/slug";

describe("parseHost", () => {
  it("finds the shop from a subdomain or custom domain", () => {
    expect(parseHost("Priya.localhost:3000", "localhost")).toEqual({ kind: "subdomain", slug: "priya" });
    expect(parseHost("priyaboutique.com.", "yourbrand.com")).toEqual({ kind: "custom", hostname: "priyaboutique.com" });
  });
  it("rejects the root, www, nested and malformed hosts", () => {
    for (const host of ["yourbrand.com", "www.yourbrand.com", "a.b.yourbrand.com", "bad host", "../x"]) {
      expect(parseHost(host, "yourbrand.com")).toBeNull();
    }
  });
});

describe("plan limits", () => {
  const store = {
    plan: { limits: { products: 2, staffLogins: 1, fullReports: false } },
    planOverrides: { fullReports: true, lockedPricePaise: 49900 },
  };
  it("applies per-shop overrides", () => {
    expect(can(store, "fullReports")).toBe(true);
    expect(can({ ...store, planOverrides: {} }, "fullReports")).toBe(false);
  });
  it("fills in limits an older plan row does not have", () => {
    expect(hasRoom(store, "categories", 49)).toBe(true);
    expect(hasRoom(store, "variantsPerProduct", 100)).toBe(false);
  });
  it("counts limits, with -1 meaning unlimited", () => {
    expect(hasRoom(store, "products", 1)).toBe(true);
    expect(hasRoom(store, "products", 2)).toBe(false);
    expect(hasRoom({ ...store, planOverrides: { products: -1 } }, "products", 999)).toBe(true);
  });
});

describe("small rules", () => {
  it("formats paise as rupees", () => {
    expect(formatPaise(49900)).toBe("₹499");
    expect(() => formatPaise(1.5)).toThrow();
  });
  it("validates shop addresses", () => {
    expect(storeSlugSchema.parse("  Meena-Silks ")).toBe("meena-silks");
    for (const bad of ["ab", "admin", "-x-", "a_b", "a..b"]) {
      expect(storeSlugSchema.safeParse(bad).success).toBe(false);
    }
  });
});
