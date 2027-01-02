import { lastDomainOrder, settleDomainOrders } from "@fashionos/core";
import { requireUser } from "@/lib/auth";
import { at } from "@/lib/base-path";
import { getAnyMembership } from "@/lib/shop";

/** Where the payment window comes back to. Razorpay's server says whether it was paid. */
export async function GET(_: Request, { params }: { params: Promise<{ storeSlug: string }> }) {
  const user = await requireUser();
  const membership = await getAnyMembership(user.id, (await params).storeSlug);
  if (membership?.role !== "OWNER") return new Response("Not found", { status: 404 });
  await settleDomainOrders(membership.storeId);
  const last = await lastDomainOrder(membership.storeId);
  const arrived = !!last?.paidAt && Date.now() - last.paidAt.getTime() < 10 * 60_000;
  return new Response(null, { status: 303, headers: { Location: at(`/${membership.store.slug}/domain?paid=${arrived ? 1 : 0}`) } });
}
