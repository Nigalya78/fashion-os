import { addReview, rateLimiter, ShopperError } from "@fashionos/core";
import { answerForm } from "@/lib/request";
import { canSeeOrder } from "@/lib/shopper";

const allow = rateLimiter(20, 10 * 60_000);

export async function POST(request: Request) {
  return answerForm(request, allow, async (store, form) => {
    const orderId = String(form.get("orderId") ?? "");
    if (!(await canSeeOrder(store.id, orderId))) throw new ShopperError("Open the order again and try once more");
    await addReview(store.id, orderId, String(form.get("productId") ?? ""), { rating: form.get("rating") ?? undefined, text: form.get("text") ?? undefined });
    return { message: "Thank you! The shop will check your review and then show it." };
  });
}
