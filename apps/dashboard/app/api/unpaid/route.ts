import { createHash, timingSafeEqual } from "node:crypto";
import { expireAllUnpaid } from "@fashionos/core";

const digest = (text: string) => createHash("sha256").update(text).digest();

/**
 * Cancels online orders nobody paid for, in every shop. Called on a schedule, see vercel.json.
 * It also happens whenever somebody orders or a seller opens their orders, so this is for quiet shops.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  if (!secret || !timingSafeEqual(digest(given), digest(`Bearer ${secret}`))) return new Response("Not found", { status: 404 });
  return Response.json({ cancelled: await expireAllUnpaid() });
}
