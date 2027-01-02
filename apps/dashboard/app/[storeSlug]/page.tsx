import { formatPaise, getLimits, listOrders, parseHome, parseProfile } from "@fashionos/core";
import { withStore } from "@fashionos/db";
import { buttonClasses, Card, CheckIcon, EmptyState, OrderIcon, PageHeader, PlusIcon, Stat } from "@fashionos/ui";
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
  const profile = parseProfile(store.profile);
  const steps = [
    { done: products > 0, label: "Add your first product", path: "/products/new" },
    { done: !!(profile.whatsapp || profile.phone), label: "Add your WhatsApp or phone number", path: "/settings" },
    { done: (store.shipping as { flatPaise?: number } | null)?.flatPaise !== undefined, label: "Set your delivery charge", path: "/delivery" },
    { done: (store.payment as { cod?: boolean } | null)?.cod !== undefined, label: "Choose how shoppers pay", path: "/payment", owner: true },
    { done: !!(profile.logoKey || profile.bannerKey), label: "Add a logo or home page picture", path: "/settings" },
    { done: parseHome(store.home).banners.length > 0, label: "Put a sale banner on your home page", path: "/home-page" },
  ].filter((s) => ("owner" in s ? membership.role === "OWNER" : membership.role !== "STAFF" || s.path === "/products/new"));
  const left = steps.filter((s) => !s.done).length;
  const used = limits.products > 0 ? Math.min(100, (products / limits.products) * 100) : 0;

  return (
    <>
      <PageHeader title={store.name}
        description={<a href={url} className="hover:text-brand-700 hover:underline">{url.replace(/^https?:\/\//, "")}</a>}
        actions={<Link href={`/${store.slug}/products/new`} className={buttonClasses()}><PlusIcon className="h-4 w-4" /> Add product</Link>} />

      {left > 0 && (
        <Card title="Finish setting up" description={`${left} ${left === 1 ? "step" : "steps"} left before you share your shop.`} flush>
          <ul className="divide-y divide-stone-100">
            {steps.map((step) => (
              <li key={step.label}>
                <Link href={`/${store.slug}${step.path}`} className="flex items-center gap-3 px-5 py-3 text-sm hover:bg-stone-50">
                  <span aria-hidden className={`flex h-5 w-5 flex-none items-center justify-center rounded-full ${step.done ? "bg-emerald-600 text-white" : "border-2 border-stone-300"}`}>
                    {step.done && <CheckIcon className="h-3 w-3" />}
                  </span>
                  <span className={step.done ? "text-stone-400 line-through" : "font-medium"}>{step.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Orders to pack" value={newOrders} detail="Ready for you to pack" />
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
