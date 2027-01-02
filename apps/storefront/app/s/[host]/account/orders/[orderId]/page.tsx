import { getFreshOrder, ownsOrder, reviewableProducts } from "@fashionos/core";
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
  const shopper = await getShopper(store.id);
  if (!shopper) redirect("/account");
  const order = (await canSeeOrder(store.id, orderId)) && (await getFreshOrder(store.id, orderId));
  if (!order) notFound();
  // A guest order tracked in this browser can be seen here, but it is not on their account.
  const [mine, toReview] = await Promise.all([ownsOrder(store.id, shopper.id, order.id), reviewableProducts(store.id, order.id)]);
  return (
    <>
      <Link href="/account#orders" className="mb-6 inline-block py-1 text-sm opacity-70 hover:underline print:hidden">← Your orders</Link>
      <OrderView order={order} store={store} back={`/account/orders/${order.id}`} signedIn mayCancel={mine} toReview={toReview} />
    </>
  );
}
