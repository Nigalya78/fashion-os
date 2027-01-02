import { remindAboutFees, settlePlanPayments } from "@fashionos/core";
import { isScheduled } from "@/lib/cron";

/** Every morning: counts fees paid by somebody who closed the page too early, then reminds owners whose time is nearly over. */
export async function GET(request: Request) {
  if (!isScheduled(request)) return new Response("Not found", { status: 404 });
  const settled = await settlePlanPayments();
  return Response.json({ settled, reminded: await remindAboutFees() });
}
