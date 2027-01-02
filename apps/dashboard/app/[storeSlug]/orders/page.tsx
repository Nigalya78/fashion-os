import { countOpenReturns, countOrders, expireUnpaid, listOrders, paymentChoices } from "@fashionos/core";
import { Button, buttonClasses, Card, controlClasses, EmptyState, OrderIcon, PageHeader } from "@fashionos/ui";
import Link from "next/link";
import { after } from "next/server";
import { RefreshOnReturn } from "@/components/refresh-on-return";
import { OrdersTable } from "@/components/orders-table";
import { requireShopPage } from "@/lib/shop";

type Props = { params: Promise<{ storeSlug: string }>; searchParams: Promise<{ cursor?: string; status?: string; q?: string }> };

const tabs = [["", "All"], ["PENDING_PAYMENT", "To be paid"], ["CONFIRMED", "To pack"], ["PACKED", "To ship"], ["SHIPPED", "On the way"], ["DELIVERED", "Delivered"], ["RETURNS", "Returns"], ["CANCELLED", "Cancelled"]] as const;

export default async function Orders({ params, searchParams }: Props) {
  const store = await requireShopPage(params);
  const { cursor, status = "", q = "" } = await searchParams;
  after(() => expireUnpaid(store.id));
  const [{ orders, nextCursor }, byStatus, openReturns] = await Promise.all([
    listOrders(store.id, cursor, undefined, { status: String(status), search: String(q), returns: status === "RETURNS" }),
    countOrders(store.id),
    countOpenReturns(store.id),
  ]);
  const counts = { ...byStatus, RETURNS: openReturns };
  // A shop that only takes cash has nothing to wait for.
  const shown = tabs.filter(([value]) => value !== "PENDING_PAYMENT" || paymentChoices(store.payment).some((choice) => choice !== "COD") || byStatus.PENDING_PAYMENT);
  return (
    <>
      <RefreshOnReturn />
      <PageHeader title="Orders" description="Newest first. Use the button on each row to move it along." />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Order status" className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
          {shown.map(([value, label]) => (
            <Link key={label} href={`?${new URLSearchParams({ ...(value && { status: value }), ...(q && { q: String(q) }) })}`} aria-current={status === value ? "page" : undefined}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${status === value ? "bg-brand-600 text-white" : "text-stone-600 hover:bg-stone-100"}`}>
              {label}{value && counts[value] ? ` (${counts[value]})` : ""}
            </Link>
          ))}
        </nav>
        <form className="flex gap-2 max-sm:w-full" role="search">
          {status && <input type="hidden" name="status" value={String(status)} />}
          <input type="search" name="q" defaultValue={q} maxLength={20} aria-label="Order number or phone" placeholder="Order no. or phone" className={`${controlClasses} !mt-0 !py-1.5 sm:!w-48`} />
          <Button type="submit" variant="secondary">Find</Button>
        </form>
      </div>
      <Card flush>
        {orders.length ? <OrdersTable slug={store.slug} orders={orders} />
          : <EmptyState icon={<OrderIcon />} title={status || q ? "No orders here" : "No orders yet"}>{status || q ? "Try another tab or number." : "Orders from your shop will show up here."}</EmptyState>}
      </Card>
      {nextCursor && <Link href={`?${new URLSearchParams({ ...(status && { status: String(status) }), ...(q && { q: String(q) }), cursor: nextCursor })}`} className={buttonClasses("secondary")}>Older orders</Link>}
    </>
  );
}
