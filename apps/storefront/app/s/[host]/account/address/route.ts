import { rateLimiter, saveShopperAddress, ShopperError } from "@fashionos/core";
import { answerForm } from "@/lib/request";
import { getShopper } from "@/lib/shopper";

const allow = rateLimiter(20, 10 * 60_000);

export async function POST(request: Request) {
  return answerForm(request, allow, async (store, form) => {
    const shopper = await getShopper(store.id);
    if (!shopper) throw new ShopperError("Please sign in again");
    await saveShopperAddress(store.id, shopper.id, Object.fromEntries(form));
    return { next: "/account#address" };
  });
}
