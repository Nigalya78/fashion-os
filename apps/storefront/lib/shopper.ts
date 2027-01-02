import { isPincode, changeSaved, changeShopperWishlist, claimOrder, findShopper, isId, MAX_SAVED, normaliseCode, ownsOrder } from "@fashionos/core";
import { cookies } from "next/headers";
import { cache } from "react";
import { cookieOptions } from "./cart";

// What one browser remembers about one shop. Cookies are per host. An account is optional.

const YEAR = 60 * 60 * 24 * 180;

const savedHere = async () => ((await cookies()).get("wishlist")?.value ?? "").split(".").filter(isId).slice(0, MAX_SAVED);

/** What the shopper saved: on their account when signed in, otherwise in this browser. */
export async function readWishlist(storeId: string): Promise<string[]> {
  const [here, shopper] = await Promise.all([savedHere(), getShopper(storeId)]);
  return shopper ? changeSaved(shopper.wishlist, here) : here;
}

export async function saveToWishlist(storeId: string, productId: string, wanted: boolean) {
  const jar = await cookies();
  const [here, shopper] = await Promise.all([savedHere(), getShopper(storeId)]);
  const [add, remove] = wanted ? [[productId], []] : [[], [productId]];
  if (!shopper) return jar.set("wishlist", changeSaved(here, add, remove).join("."), { ...cookieOptions, maxAge: YEAR });
  await changeShopperWishlist(storeId, shopper.id, [...add, ...here], remove);
  jar.delete("wishlist");
}

/** Whether a signed-in shopper still has a list in this browser only: from before lists were kept on accounts, or because joining it failed. */
export async function hasLooseWishlist(storeId: string): Promise<boolean> {
  return (await savedHere()).length > 0 && !!(await getShopper(storeId));
}

/** Moves that list to the account. */
export async function keepWishlist(storeId: string) {
  const [here, shopper] = await Promise.all([savedHere(), getShopper(storeId)]);
  if (!shopper || !here.length) return;
  await changeShopperWishlist(storeId, shopper.id, here);
  (await cookies()).delete("wishlist");
}

/** Products looked at lately, newest first. The product page's script writes it. */
export async function readSeen(): Promise<string[]> {
  return ((await cookies()).get("seen")?.value ?? "").split(".").filter(isId).slice(0, 8);
}

export async function readCoupon(): Promise<string> {
  return normaliseCode((await cookies()).get("coupon")?.value ?? "");
}

const FIELDS = ["name", "phone", "address", "city", "state", "pincode", "email"] as const;

/** The delivery details used last time, so a returning shopper does not retype them. */
export async function readDetails(): Promise<Record<string, string>> {
  try {
    const saved = JSON.parse((await cookies()).get("details")?.value ?? "{}") as Record<string, unknown>;
    return Object.fromEntries(FIELDS.flatMap((f) => (typeof saved[f] === "string" ? [[f, saved[f].slice(0, 300)]] : [])));
  } catch {
    return {};
  }
}

/** Where they want it delivered: what they last checked, then their account's address, then what this device remembers. */
export async function readPincode(storeId: string): Promise<string> {
  const [jar, shopper, details] = await Promise.all([cookies(), getShopper(storeId), readDetails()]);
  const known = [jar.get("pincode")?.value, (shopper?.address as Record<string, unknown> | undefined)?.pincode, details.pincode];
  return known.find((p): p is string => typeof p === "string" && isPincode(p)) ?? "";
}

export async function writeDetails(form: FormData) {
  const jar = await cookies();
  if (form.get("remember") !== "on") return jar.delete("details");
  const details = Object.fromEntries(FIELDS.map((f) => [f, String(form.get(f) ?? "").slice(0, 300)]));
  jar.set("details", JSON.stringify(details), { ...cookieOptions, maxAge: YEAR });
}

// ---------- orders of this browser ----------

const LAST = "last_order";

/** The orders this browser placed or tracked within the hour, newest first. More than one: people order in two tabs. */
export const readLastOrders = async () => ((await cookies()).get(LAST)?.value ?? "").split(".").filter(isId).slice(0, 5);

export async function rememberOrder(orderId: string) {
  const others = (await readLastOrders()).filter((id) => id !== orderId);
  (await cookies()).set(LAST, [orderId, ...others].slice(0, 5).join("."), { ...cookieOptions, maxAge: 60 * 60 });
}

/** Where a form on an order page leads back to. */
export const backToOrder = (form: FormData, orderId: string) => (String(form.get("back")).startsWith("/order/placed") ? `/order/placed?order=${orderId}` : `/account/orders/${orderId}`);

// ---------- signed-in shopper ----------

const SESSION = "shopper";

/** Looked up once per request. */
export const getShopper = cache(async (storeId: string) => findShopper(storeId, (await cookies()).get(SESSION)?.value));

export async function writeSession(token: string) {
  (await cookies()).set(SESSION, token, { ...cookieOptions, maxAge: 60 * 60 * 24 * 60 });
}

/** Signs this browser in. What it was keeping joins the account: the order just placed or tracked, and the wishlist. */
export async function enterAccount(storeId: string, token: string) {
  const jar = await cookies();
  const shopper = await findShopper(storeId, token);
  if (shopper) {
    const here = await savedHere();
    const [joined] = await Promise.all([
      // If this fails the list stays in the browser, where it still counts, and the next page tries again.
      here.length ? changeShopperWishlist(storeId, shopper.id, here).then(() => true, () => false) : true,
      ...(await readLastOrders()).map((id) => claimOrder(storeId, shopper.id, id)),
    ]);
    if (joined) jar.delete("wishlist");
  }
  await writeSession(token);
  return shopper;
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
  if ((await readLastOrders()).includes(orderId)) return true;
  const shopper = await getShopper(storeId);
  return !!shopper && ownsOrder(storeId, shopper.id, orderId);
}
