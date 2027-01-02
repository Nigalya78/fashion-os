import { RazorpayError, rateLimiter, readRazorpayWebhook } from "@fashionos/core";
import { clientIp, storeForRequest } from "@/lib/request";

const MAX = 200_000;

/** The body as text, or null once it grows past the limit, whatever length it claimed. */
async function read(request: Request): Promise<string | null> {
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of (request.body ?? []) as unknown as AsyncIterable<Uint8Array>) {
    if ((size += part.length) > MAX) return null;
    parts.push(part);
  }
  return Buffer.concat(parts).toString("utf8");
}

const allow = rateLimiter(300, 60_000);

/** Razorpay calls this when a payment goes through, even if the shopper has closed the page. */
export async function POST(request: Request) {
  const store = await storeForRequest(request);
  if (!store) return new Response("Not found", { status: 404 });
  if (!allow(`${store.id}:${clientIp(request)}`)) return new Response("Too many requests", { status: 429 });
  if (Number(request.headers.get("content-length") ?? 0) > MAX) return new Response("Too large", { status: 413 });
  const body = await read(request);
  if (body === null) return new Response("Too large", { status: 413 });
  try {
    // The signature covers the exact bytes, so the body is read as text.
    const known = await readRazorpayWebhook(store.id, body, request.headers.get("x-razorpay-signature") ?? "");
    return new Response(known ? "ok" : "Bad signature", { status: known ? 200 : 401 });
  } catch (error) {
    if (!(error instanceof RazorpayError)) throw error;
    return new Response("Try again later", { status: 503 });
  }
}
