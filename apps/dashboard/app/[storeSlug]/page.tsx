import { monthlyPrice, formatPaise, getLimits, listOrders, LOW_STOCK, lowStock, parseHome, parseProfile, photoMbUsed, showMb, variantLabel } from "@fashionos/core";
import { withStore } from "@fashionos/db";
import { Badge, buttonClasses, Card, CheckIcon, EmptyState, OrderIcon, PageHeader, PlusIcon, Stat } from "@fashionos/ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RefreshOnReturn } from "@/components/refresh-on-return";
import { OrdersTable } from "@/components/orders-table";
import { requireUser } from "@/lib/auth";
import { getMembership, shopUrl } from "@/lib/shop";

/** How much of something the plan allows is taken. Amber when nearly full. */
const Used = ({ part, text }: { part: number; text: string }) => (
  <div>
    <div className="h-2 overflow-hidden rounded-full bg-stone-100">
      <div className={`h-full rounded-full ${part >= 0.9 ? "bg-amber-500" : "bg-brand-500"}`} style={{ width: `${Math.min(100, part * 100)}%` }} />
    </div>
    <p className="mt-1.5 text-xs text-stone-500">{text}{part >= 0.9 && ". Nearly full."}</p>
  </div>
);

export default async function StoreOverview({ params }: { params: Promise<{ storeSlug: string }> }) {
  const user = await requireUser();
  const membership = await getMembership(user.id, (await params).storeSlug);
  if (!membership) notFound();
  const { store } = membership;

  const [[products, newOrders, sales], { orders }, low, photoMb] = await Promise.all([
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
    lowStock(store.id),
    photoMbUsed(store.id),
  ]);
  const limits = getLimits(store);
  const url = shopUrl(store.slug, store.domain);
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

  return (
    <>
      <RefreshOnReturn />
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
                  <span className={step.done ? "text-stone-500 line-through" : "font-medium"}>{step.label}</span>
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

      {low.count > 0 && (
        <Card title="Running low" description={`${LOW_STOCK} or fewer left. Add stock before they sell out.`} flush>
          <ul className="divide-y divide-stone-100">
            {low.items.map((v) => (
              <li key={v.id}>
                <Link href={`/${store.slug}/products/${v.product.id}`} className="flex items-center justify-between gap-4 px-5 py-3 text-sm hover:bg-stone-50">
                  <span className="min-w-0 break-words"><span className="font-medium">{v.product.title}</span>{variantLabel(v) && <span className="text-stone-500"> · {variantLabel(v)}</span>}</span>
                  <span className="flex-none"><Badge tone={v.stock ? "amber" : "red"}>{v.stock ? `${v.stock} left` : "Sold out"}</Badge></span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="border-t border-stone-100 px-5 py-3 text-sm">
            <Link href={`/${store.slug}/products?stock=low&status=ACTIVE`} className="inline-block py-1 font-semibold text-brand-700 hover:underline">{low.count > low.items.length ? `See all ${low.count}` : "See the products"}</Link>
          </p>
        </Card>
      )}

      <Card title="Your plan">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-semibold">{store.plan.name}</p>
          <p className="text-sm text-stone-500">{formatPaise(monthlyPrice(store))} a month · {limits.staffLogins === -1 ? "Unlimited staff logins" : `${limits.staffLogins} staff ${limits.staffLogins === 1 ? "login" : "logins"}`}</p>
        </div>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {limits.products > 0 && <Used part={products / limits.products} text={`${products} of ${limits.products} products used`} />}
          {limits.photoMb > 0 && <Used part={photoMb / limits.photoMb} text={`${showMb(photoMb)} of ${showMb(limits.photoMb)} for photos used`} />}
        </div>
        <p className="mt-3 text-sm text-stone-500">Up to {limits.categories} categories, and {limits.variantsPerProduct} sizes and colours per product.</p>
      </Card>
    </>
  );
}
