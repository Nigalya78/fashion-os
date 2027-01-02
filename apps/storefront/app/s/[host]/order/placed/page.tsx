import { getFreshOrder, reviewableProducts } from "@fashionos/core";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { OrderView } from "@/components/order-view";
import { getShopper } from "@/lib/shopper";
import { getStore } from "@/lib/store";

export const metadata: Metadata = { title: "Your order" };

/** The order this browser placed or tracked last. */
export default async function PlacedOrder({ params, searchParams }: {
  params: Promise<{ host: string }>; searchParams: Promise<{ kept?: string }>;
}) {
  const store = await getStore((await params).host);
  const id = (await cookies()).get("last_order")?.value;
  const [order, shopper] = await Promise.all([id ? getFreshOrder(store.id, id) : null, getShopper(store.id)]);
  if (!order) notFound();
  return <OrderView order={order} store={store} back="/order/placed" kept={!!(await searchParams).kept} signedIn={!!shopper} toReview={await reviewableProducts(store.id, order.id)} />;
}
