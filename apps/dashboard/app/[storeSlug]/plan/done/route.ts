import { listPlanPayments, settlePlanPayments } from "@fashionos/core";
import { requireUser } from "@/lib/auth";
import { getAnyMembership } from "@/lib/shop";
import { at } from "@/lib/base-path";

/** Where the payment window comes back to. Razorpay's server says whether it was paid. */
export async function GET(_: Request, { params }: { params: Promise<{ storeSlug: string }> }) {
  const user = await requireUser();
  const membership = await getAnyMembership(user.id, (await params).storeSlug);
  if (membership?.role !== "OWNER") return new Response("Not found", { status: 404 });
  await settlePlanPayments(membership.storeId);
  // Looked up, because the daily check may have counted it a moment earlier.
  const [last] = await listPlanPayments(membership.storeId, 1);
  const arrived = !!last && Date.now() - last.paidAt!.getTime() < 10 * 60_000;
  return new Response(null, { status: 303, headers: { Location: at(`/${membership.store.slug}${arrived && membership.store.opensOnPayment ? "" : `/plan?paid=${arrived ? 1 : 0}`}`) } });
}
