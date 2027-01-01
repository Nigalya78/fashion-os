import { shopperSignOut } from "@fashionos/core";
import { cookies } from "next/headers";
import { isSameOrigin, seeOther, storeForRequest } from "@/lib/request";
import { takeSession } from "@/lib/shopper";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const store = await storeForRequest(request);
  const token = await takeSession();
  // The next person on this device must not see the last order either.
  (await cookies()).delete("last_order");
  if (store && token) await shopperSignOut(store.id, token);
  return seeOther("/account");
}
