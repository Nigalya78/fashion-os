import { describe, expect, it } from "vitest";
import { rateLimiter } from "../src/rate-limit";
import { ttlCache } from "../../../apps/storefront/lib/ttl-cache";
import { addressSchema, fieldErrors, personName } from "../src/validation";

const good = { name: "Asha", phone: "+91 98765-43210", address: "12 Main Road", city: "மதுரை", state: "Tamil Nadu", pincode: "625001" };

describe("form rules", () => {
  it("accepts a normal address and cleans the phone number", () => {
    expect(addressSchema.parse(good).phone).toBe("9876543210");
    expect(addressSchema.parse({ ...good, phone: "09876543210" }).phone).toBe("9876543210");
  });
  it("reports every bad field at once", () => {
    const result = addressSchema.safeParse({ name: "12", phone: "12345", address: "x", city: "", state: "Tamil Nadu", pincode: "012345" });
    expect(result.success).toBe(false);
    expect(Object.keys(fieldErrors(result.error!))).toEqual(["name", "phone", "address", "city", "pincode"]);
  });
  it("needs a real name", () => {
    for (const bad of ["", " a ", "1234", "x".repeat(81)]) expect(personName.safeParse(bad).success).toBe(false);
  });
});

describe("browsing cache", () => {
  it("shares a load, expires, forgets failures and stays bounded", async () => {
    let loads = 0;
    const cached = ttlCache<number>(20, 2);
    const load = async () => ++loads;
    expect(await Promise.all([cached("a", load), cached("a", load)])).toEqual([1, 1]);
    await new Promise((r) => setTimeout(r, 30));
    expect(await cached("a", load)).toBe(2);
    await expect(cached("bad", () => Promise.reject(new Error("down")))).rejects.toThrow("down");
    expect(await cached("bad", load)).toBe(3);
    await cached("c", load);
    expect(await cached("a", load)).toBe(5);
  });
});

describe("rate limit", () => {
  it("blocks past the limit, per key, until the window ends", () => {
    const allow = rateLimiter(2, 1000);
    expect([allow("a", 0), allow("a", 1), allow("a", 2), allow("b", 3)]).toEqual([true, true, false, true]);
    expect(allow("a", 1001)).toBe(true);
  });
  it("keeps blocking a key when the table is full", () => {
    const allow = rateLimiter(2, 1000, 2);
    expect([allow("a", 0), allow("a", 1), allow("a", 2)]).toEqual([true, true, false]);
    allow("b", 3);
    allow("c", 4);
    expect(allow("a", 5)).toBe(false);
  });
});
