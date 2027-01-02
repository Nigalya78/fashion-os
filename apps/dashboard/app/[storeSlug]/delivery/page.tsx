import { parsePayment, parseShipping } from "@fashionos/core";
import { PageHeader } from "@fashionos/ui";
import { DeliveryEditor } from "@/components/delivery-editor";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getMembership } from "@/lib/shop";

export default async function Delivery({ params }: { params: Promise<{ storeSlug: string }> }) {
  const membership = await getMembership((await requireUser()).id, (await params).storeSlug);
  if (!membership || membership.role === "STAFF") notFound();
  const { store, role } = membership;
  return (
    <>
      <PageHeader title="Delivery" description="What delivery costs, how long it takes, and cash on delivery." />
      <DeliveryEditor storeSlug={store.slug} shipping={parseShipping(store.shipping)} payment={role === "OWNER" ? parsePayment(store.payment) : null} />
    </>
  );
}
