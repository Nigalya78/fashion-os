import { getFreshOrder, reviewableProducts } from "@fashionos/core";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { OrderView } from "@/components/order-view";
import { canSeeOrder, getShopper } from "@/lib/shopper";
import { getStore } from "@/lib/store";

export const metadata: Metadata = { title: "Your order" };

export default async function AccountOrder({ params }: { params: Promise<{ host: string; orderId: string }> }) {
  const { host, orderId } = await params;
  const store = await getStore(host);
  if (!(await getShopper(store.id))) redirect("/account");
  const order = (await canSeeOrder(store.id, orderId)) && (await getFreshOrder(store.id, orderId));
  if (!order) notFound();
  return (
    <>
      <Link href="/account#orders" className="mb-6 inline-block py-1 text-sm opacity-70 hover:underline print:hidden">← Your orders</Link>
      <OrderView order={order} store={store} back={`/account/orders/${order.id}`} signedIn mayCancel toReview={await reviewableProducts(store.id, order.id)} />
    </>
  );
}
