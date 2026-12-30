import { isId, normaliseCode } from "@fashionos/core";
import { cookies } from "next/headers";
import { cookieOptions } from "./cart";

// What one browser remembers about one shop. Cookies are per host, and no account is needed.

export const MAX_SAVED = 60;
const YEAR = 60 * 60 * 24 * 180;

export async function readWishlist(): Promise<string[]> {
  return ((await cookies()).get("wishlist")?.value ?? "").split(".").filter(isId).slice(0, MAX_SAVED);
}

export async function writeWishlist(ids: string[]) {
  (await cookies()).set("wishlist", ids.slice(0, MAX_SAVED).join("."), { ...cookieOptions, maxAge: YEAR });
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
