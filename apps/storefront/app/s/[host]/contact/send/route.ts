import { rateLimiter, sendMessage } from "@fashionos/core";
import { answerForm } from "@/lib/request";

const allow = rateLimiter(5, 10 * 60_000);

export async function POST(request: Request) {
  return answerForm(request, allow, async (store, form) => {
    await sendMessage(store.id, Object.fromEntries(form));
    return { message: "Sent. The shop will get back to you." };
  });
}
