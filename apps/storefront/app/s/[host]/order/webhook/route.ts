import { RazorpayError, rateLimiter, readRazorpayWebhook } from "@fashionos/core";
import { clientIp, storeForRequest } from "@/lib/request";

const allow = rateLimiter(300, 60_000);

/** Razorpay calls this when a payment goes through, even if the shopper has closed the page. */
export async function POST(request: Request) {
  const store = await storeForRequest(request);
  if (!store) return new Response("Not found", { status: 404 });
  if (!allow(`${store.id}:${clientIp(request)}`)) return new Response("Too many requests", { status: 429 });
  if (Number(request.headers.get("content-length") ?? 0) > 200_000) return new Response("Too large", { status: 413 });
  try {
    // The signature covers the exact bytes, so the body is read as text.
    const known = await readRazorpayWebhook(store.id, await request.text(), request.headers.get("x-razorpay-signature") ?? "");
    return new Response(known ? "ok" : "Bad signature", { status: known ? 200 : 401 });
  } catch (error) {
    if (!(error instanceof RazorpayError)) throw error;
    return new Response("Try again later", { status: 503 });
  }
}
