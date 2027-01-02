import { givePaymentRef, OrderError, rateLimiter } from "@fashionos/core";
import { answerForm } from "@/lib/request";
import { canSeeOrder } from "@/lib/shopper";

const allow = rateLimiter(10, 10 * 60_000);

export async function POST(request: Request) {
  return answerForm(request, allow, async (store, form) => {
    const orderId = String(form.get("orderId") ?? "");
    if (!(await canSeeOrder(store.id, orderId))) throw new OrderError("Open the order again and try once more");
    await givePaymentRef(store.id, orderId, String(form.get("paymentRef") ?? ""));
    return { next: form.get("back") === "/order/placed" ? "/order/placed" : `/account/orders/${orderId}` };
  });
}
