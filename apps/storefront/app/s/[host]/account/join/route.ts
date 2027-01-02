import { rateLimiter, saveShopperAddress, shopperSignUp } from "@fashionos/core";
import { answerForm } from "@/lib/request";
import { enterAccount, readDetails } from "@/lib/shopper";

const allow = rateLimiter(10, 10 * 60_000);

export async function POST(request: Request) {
  return answerForm(request, allow, async (store, form) => {
    const token = await shopperSignUp(store.id, Object.fromEntries(form));
    const [shopper, details] = await Promise.all([enterAccount(store.id, token), readDetails()]);
    // The address they asked this device to remember joins too. The account exists by now, so a failure here is not theirs to see.
    if (shopper && details.address) await saveShopperAddress(store.id, shopper.id, details).catch(() => undefined);
    return { next: form.get("next") === "/checkout" ? "/checkout" : "/account" };
  });
}
