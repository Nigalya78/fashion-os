import { allowTry, forgetTries, rateLimiter, ShopperError, shopperSignIn } from "@fashionos/core";
import { answerForm } from "@/lib/request";
import { enterAccount } from "@/lib/shopper";

const allow = rateLimiter(15, 10 * 60_000);

export async function POST(request: Request) {
  return answerForm(request, allow, async (store, form) => {
    const phone = String(form.get("phone") ?? "");
    // Whatever address the guesses come from, one account is only tried so often.
    const key = `shopper:${store.id}:${phone.replace(/\D/g, "").slice(-10)}`;
    if (!(await allowTry(key, 10, 10))) throw new ShopperError("Too many tries. Please wait a few minutes.");
    const token = await shopperSignIn(store.id, phone, String(form.get("password") ?? ""));
    await forgetTries(key);
    await enterAccount(store.id, token);
    return { next: form.get("next") === "/checkout" ? "/checkout" : "/account" };
  });
}
