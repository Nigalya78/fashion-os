import { cookies } from "next/headers";
import { claimOrder, findShopper, rateLimiter, saveShopperAddress, shopperSignUp } from "@fashionos/core";
import { answerForm } from "@/lib/request";
import { readDetails, writeSession } from "@/lib/shopper";

const allow = rateLimiter(10, 10 * 60_000);

export async function POST(request: Request) {
  return answerForm(request, allow, async (store, form) => {
    const token = await shopperSignUp(store.id, Object.fromEntries(form));
    // The order just placed or tracked in this browser joins the account.
    const shopper = await findShopper(store.id, token);
    if (shopper) {
      const details = await readDetails();
      await Promise.all([
        claimOrder(store.id, shopper.id, (await cookies()).get("last_order")?.value),
        // So does the address they asked this device to remember. The account exists by now, so a failure here is not theirs to see.
        details.address && saveShopperAddress(store.id, shopper.id, details).catch(() => undefined),
      ]);
    }
    await writeSession(token);
    return { next: form.get("next") === "/checkout" ? "/checkout" : "/account" };
  });
}
