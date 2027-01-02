import { rateLimiter, resetShopperPassword } from "@fashionos/core";
import { answerForm } from "@/lib/request";
import { enterAccount } from "@/lib/shopper";

const allow = rateLimiter(10, 10 * 60_000);

export async function POST(request: Request) {
  return answerForm(request, allow, async (store, form) => {
    const token = await resetShopperPassword(store.id, String(form.get("token") ?? ""), form.get("password"));
    await enterAccount(store.id, token);
    return { next: form.get("next") === "/checkout" ? "/checkout" : "/account" };
  });
}
