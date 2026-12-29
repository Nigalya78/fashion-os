import { listOrders } from "@fashionos/core";
import { buttonClasses, Card, EmptyState, OrderIcon, PageHeader } from "@fashionos/ui";
import Link from "next/link";
import { OrdersTable } from "@/components/orders-table";
import { requireShopPage } from "@/lib/shop";

type Props = { params: Promise<{ storeSlug: string }>; searchParams: Promise<{ cursor?: string }> };

export default async function Orders({ params, searchParams }: Props) {
  const store = await requireShopPage(params);
  const { orders, nextCursor } = await listOrders(store.id, (await searchParams).cursor);
  return (
    <>
      <PageHeader title="Orders" description="Newest first. Open an order to pack and ship it." />
      <Card flush>
        {orders.length ? <OrdersTable slug={store.slug} orders={orders} />
          : <EmptyState icon={<OrderIcon />} title="No orders yet">Orders from your shop will show up here.</EmptyState>}
      </Card>
      {nextCursor && <Link href={`?cursor=${nextCursor}`} className={buttonClasses("secondary")}>Older orders</Link>}
    </>
  );
}
