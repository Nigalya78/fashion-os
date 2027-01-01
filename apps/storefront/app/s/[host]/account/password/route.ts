import { changeShopperPassword, rateLimiter, ShopperError } from "@fashionos/core";
import { answerForm } from "@/lib/request";
import { getShopper, writeSession } from "@/lib/shopper";

// Low: this is also a place to guess the current password.
const allow = rateLimiter(6, 10 * 60_000);

export async function POST(request: Request) {
  return answerForm(request, allow, async (store, form) => {
    const shopper = await getShopper(store.id);
    if (!shopper) throw new ShopperError("Please sign in again");
    await writeSession(await changeShopperPassword(store.id, shopper.id, String(form.get("current") ?? ""), form.get("password")));
    return { message: "Password changed. Other devices have been signed out." };
  });
}
