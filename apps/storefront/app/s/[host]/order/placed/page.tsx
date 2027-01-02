import { getFreshOrder, reviewableProducts } from "@fashionos/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OrderView } from "@/components/order-view";
import { getShopper, readLastOrders } from "@/lib/shopper";
import { getStore } from "@/lib/store";

export const metadata: Metadata = { title: "Your order" };

/** An order this browser placed or tracked: the one asked for, or the last. */
export default async function PlacedOrder({ params, searchParams }: {
  params: Promise<{ host: string }>; searchParams: Promise<{ kept?: string; order?: string }>;
}) {
  const store = await getStore((await params).host);
  const [last, { kept, order: wanted }] = await Promise.all([readLastOrders(), searchParams]);
  const id = wanted ? last.find((each) => each === wanted) : last[0];
  const [order, shopper] = await Promise.all([id ? getFreshOrder(store.id, id) : null, getShopper(store.id)]);
  if (!order) notFound();
  return <OrderView order={order} store={store} back={`/order/placed?order=${order.id}`} kept={!!kept} signedIn={!!shopper} toReview={await reviewableProducts(store.id, order.id)} />;
}
