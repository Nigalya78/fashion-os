import { checkPendingDomains } from "@fashionos/core";
import { isScheduled } from "@/lib/cron";

/** Every day: starts using domains whose records are in place by now. */
export async function GET(request: Request) {
  if (!isScheduled(request)) return new Response("Not found", { status: 404 });
  return Response.json({ connected: await checkPendingDomains() });
}
