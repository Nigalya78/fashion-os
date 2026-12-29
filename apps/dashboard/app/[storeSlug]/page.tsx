import { formatPaise, getLimits, listOrders } from "@fashionos/core";
import { withStore } from "@fashionos/db";
import { buttonClasses, Card, EmptyState, OrderIcon, PageHeader, PlusIcon, Stat } from "@fashionos/ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OrdersTable } from "@/components/orders-table";
import { requireUser } from "@/lib/auth";
import { getMembership, shopUrl } from "@/lib/shop";

export default async function StoreOverview({ params }: { params: Promise<{ storeSlug: string }> }) {
  const user = await requireUser();
  const membership = await getMembership(user.id, (await params).storeSlug);
  if (!membership) notFound();
  const { store } = membership;

  const [[products, newOrders, sales], { orders }] = await Promise.all([
    withStore(store.id, async (tx) => [
      await tx.product.count({ where: { status: { not: "ARCHIVED" } } }),
      await tx.order.count({ where: { status: "CONFIRMED" } }),
      // Recent orders only, so this stays quick however long the shop has traded.
      await tx.order.aggregate({
        where: {
          status: { in: ["CONFIRMED", "PACKED", "SHIPPED", "DELIVERED"] },
          createdAt: { gte: new Date(Date.now() - 30 * 86_400_000) },
        },
        _sum: { totalPaise: true },
        _count: true,
      }),
    ] as const),
    listOrders(store.id, undefined, 5),
  ]);
  const limits = getLimits(store);
  const url = shopUrl(store.slug);
  const used = limits.products > 0 ? Math.min(100, (products / limits.products) * 100) : 0;

  return (
    <>
      <PageHeader title={store.name}
        description={<a href={url} className="hover:text-brand-700 hover:underline">{url.replace(/^https?:\/\//, "")}</a>}
        actions={<Link href={`/${store.slug}/products/new`} className={buttonClasses()}><PlusIcon className="h-4 w-4" /> Add product</Link>} />

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Orders to pack" value={newOrders} detail="New cash on delivery orders" />
        <Stat label="Order value, last 30 days" value={formatPaise(sales._sum.totalPaise ?? 0)} detail={`${sales._count} ${sales._count === 1 ? "order" : "orders"}, not counting cancelled`} />
        <Stat label="Products" value={products} detail={limits.products === -1 ? "Unlimited on your plan" : `of ${limits.products} on your plan`} />
      </div>

      <Card title="Recent orders" flush>
        {orders.length ? (
          <>
            <OrdersTable slug={store.slug} orders={orders} />
            <p className="border-t border-stone-100 px-5 py-3 text-sm">
              <Link href={`/${store.slug}/orders`} className="font-semibold text-brand-700 hover:underline">View all orders</Link>
            </p>
          </>
        ) : (
          <EmptyState icon={<OrderIcon />} title="No orders yet">Share your shop address with customers. Orders will show up here.</EmptyState>
        )}
      </Card>

      <Card title="Your plan">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-semibold">{store.plan.name}</p>
          <p className="text-sm text-stone-500">{formatPaise(store.plan.pricePaise)} a month · {limits.staffLogins === -1 ? "Unlimited staff logins" : `${limits.staffLogins} staff ${limits.staffLogins === 1 ? "login" : "logins"}`}</p>
        </div>
        {limits.products > 0 && (
          <div className="mt-3">
            <div className="h-2 overflow-hidden rounded-full bg-stone-100">
              <div className="h-full rounded-full bg-brand-500" style={{ width: `${used}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-stone-500">{products} of {limits.products} products used</p>
          </div>
        )}
        <p className="mt-3 text-sm text-stone-500">Up to {limits.categories} categories, and {limits.variantsPerProduct} sizes and colours per product.</p>
      </Card>
    </>
  );
}
