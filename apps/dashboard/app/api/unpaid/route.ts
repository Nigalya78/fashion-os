import { clearOldTries, expireAllUnpaid } from "@fashionos/core";
import { isScheduled } from "@/lib/cron";

/**
 * Cancels online orders nobody paid for, in every shop. Called on a schedule, see vercel.json.
 * It also happens whenever somebody orders or a seller opens their orders, so this is for quiet shops.
 */
export async function GET(request: Request) {
  if (!isScheduled(request)) return new Response("Not found", { status: 404 });
  await clearOldTries();
  return Response.json({ cancelled: await expireAllUnpaid() });
}
