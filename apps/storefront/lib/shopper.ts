import { findShopper, isId, normaliseCode, ownsOrder } from "@fashionos/core";
import { cookies } from "next/headers";
import { cache } from "react";
import { cookieOptions } from "./cart";

// What one browser remembers about one shop. Cookies are per host. An account is optional.

export const MAX_SAVED = 60;
const YEAR = 60 * 60 * 24 * 180;

export async function readWishlist(): Promise<string[]> {
  return ((await cookies()).get("wishlist")?.value ?? "").split(".").filter(isId).slice(0, MAX_SAVED);
}

export async function writeWishlist(ids: string[]) {
  (await cookies()).set("wishlist", ids.slice(0, MAX_SAVED).join("."), { ...cookieOptions, maxAge: YEAR });
}

/** Products looked at lately, newest first. The product page's script writes it. */
export async function readSeen(): Promise<string[]> {
  return ((await cookies()).get("seen")?.value ?? "").split(".").filter(isId).slice(0, 8);
}

export async function readCoupon(): Promise<string> {
  return normaliseCode((await cookies()).get("coupon")?.value ?? "");
}

const FIELDS = ["name", "phone", "address", "city", "state", "pincode"] as const;

/** The delivery details used last time, so a returning shopper does not retype them. */
export async function readDetails(): Promise<Record<string, string>> {
  try {
    const saved = JSON.parse((await cookies()).get("details")?.value ?? "{}") as Record<string, unknown>;
    return Object.fromEntries(FIELDS.flatMap((f) => (typeof saved[f] === "string" ? [[f, saved[f].slice(0, 300)]] : [])));
  } catch {
    return {};
  }
}

export async function writeDetails(form: FormData) {
  const jar = await cookies();
  if (form.get("remember") !== "on") return jar.delete("details");
  const details = Object.fromEntries(FIELDS.map((f) => [f, String(form.get(f) ?? "").slice(0, 300)]));
  jar.set("details", JSON.stringify(details), { ...cookieOptions, maxAge: YEAR });
}

// ---------- signed-in shopper ----------

const SESSION = "shopper";

/** Looked up once per request. */
export const getShopper = cache(async (storeId: string) => findShopper(storeId, (await cookies()).get(SESSION)?.value));

export async function writeSession(token: string) {
  (await cookies()).set(SESSION, token, { ...cookieOptions, maxAge: 60 * 60 * 24 * 60 });
}

/** Removes the session cookie and returns what was in it. */
export async function takeSession() {
  const jar = await cookies();
  const token = jar.get(SESSION)?.value;
  jar.delete(SESSION);
  return token;
}

/** Theirs if this browser placed or tracked it, or if it is on their account. */
export async function canSeeOrder(storeId: string, orderId: string): Promise<boolean> {
  if (!isId(orderId)) return false;
  if ((await cookies()).get("last_order")?.value === orderId) return true;
  const shopper = await getShopper(storeId);
  return !!shopper && ownsOrder(storeId, shopper.id, orderId);
}
