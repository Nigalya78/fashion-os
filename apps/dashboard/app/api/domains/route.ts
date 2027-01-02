import { checkPendingDomains, dropExpiredDomains, remindAboutDomains, settleDomainOrders } from "@fashionos/core";
import { isScheduled } from "@/lib/cron";

/** Every day: finds payments nobody came back from, starts using domains whose records are in place by now, reminds owners, and lets go of names that ran out. */
export async function GET(request: Request) {
  if (!isScheduled(request)) return new Response("Not found", { status: 404 });
  const paid = await settleDomainOrders();
  const connected = await checkPendingDomains();
  const reminded = await remindAboutDomains();
  return Response.json({ paid, connected, reminded, dropped: await dropExpiredDomains() });
}
