import { cancelOwnOrder, mailOrder, OrderError, ownsOrder, rateLimiter } from "@fashionos/core";
import { after } from "next/server";
import { answerForm } from "@/lib/request";
import { getShopper } from "@/lib/shopper";

const allow = rateLimiter(10, 10 * 60_000);

/** From the shopper's own account only. Everyone else asks the shop. */
export async function POST(request: Request) {
  return answerForm(request, allow, async (store, form) => {
    const orderId = String(form.get("orderId") ?? "");
    const shopper = await getShopper(store.id);
    if (!shopper || !(await ownsOrder(store.id, shopper.id, orderId))) throw new OrderError("Sign in and open the order from your account");
    await cancelOwnOrder(store.id, orderId);
    after(() => mailOrder(store.id, orderId, "shopper"));
    return { next: `/account/orders/${orderId}` };
  });
}
