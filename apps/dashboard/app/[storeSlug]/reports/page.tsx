import { allowedRanges, formatPaise, readRange, reportRanges, salesReport } from "@fashionos/core";
import { buttonClasses, Card, ChartIcon, EmptyState, PageHeader, Stat, Table } from "@fashionos/ui";
import { Bars } from "@fashionos/ui/bars";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getMembership } from "@/lib/shop";
import { at } from "@/lib/base-path";

const methods: Record<string, string> = { COD: "Cash on delivery", RAZORPAY: "Online", UPI: "UPI ID" };

/** "12% more than the 30 days before", or nothing when there is nothing to compare with. */
function compare(now: number, before: number, range: string) {
  if (!before) return `Nothing in the ${range} before`;
  const change = Math.round(((now - before) / before) * 100);
  return change ? `${Math.abs(change)}% ${change > 0 ? "more" : "less"} than the ${range} before` : `Same as the ${range} before`;
}

export default async function Reports({ params, searchParams }: { params: Promise<{ storeSlug: string }>; searchParams: Promise<{ days?: string }> }) {
  const user = await requireUser();
  const membership = await getMembership(user.id, (await params).storeSlug);
  if (!membership || membership.role === "STAFF") notFound();
  const { store } = membership;
  const days = readRange(store, (await searchParams).days);
  const ranges = allowedRanges(store);
  const range = reportRanges[days];
  const report = await salesReport(store.id, days);
  return (
    <>
      <PageHeader title="Reports" description="What you sold. Cancelled and unpaid orders are left out."
        actions={<a href={at(`/${store.slug}/reports/orders?days=${days}`)} download className={buttonClasses("secondary")}>Download orders</a>} />
      <nav aria-label="Period" className="flex flex-wrap items-center gap-1">
        {ranges.map((value) => (
          <Link key={value} href={`?days=${value}`} aria-current={value === days ? "page" : undefined}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${value === days ? "bg-brand-600 text-white" : "text-stone-600 hover:bg-stone-100"}`}>{reportRanges[value]}</Link>
        ))}
        {ranges.length < Object.keys(reportRanges).length && <span className="px-2 text-sm text-stone-500">Longer periods come with a bigger pack.</span>}
      </nav>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Sales" value={formatPaise(report.paise)} detail={compare(report.paise, report.previous.paise, range)} />
        <Stat label="Orders" value={report.orders} detail={compare(report.orders, report.previous.orders, range)} />
        <Stat label="Average order" value={formatPaise(report.orders ? Math.round(report.paise / report.orders) : 0)} detail={`${report.cancelled} ${report.cancelled === 1 ? "order" : "orders"} cancelled`} />
      </div>
      {report.orders === 0 ? (
        <Card flush><EmptyState icon={<ChartIcon />} title="Nothing sold in this period">Choose a longer period, or share your shop to get orders.</EmptyState></Card>
      ) : (
        <>
          <Card title={days === 365 ? "Sales by month" : "Sales by day"}><Bars bars={report.bars.map((b) => ({ key: b.key, count: b.orders, paise: b.paise }))} format={formatPaise} one="order" many="orders" /></Card>
          <div className="grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
            <Card title="Sold most" flush>
              <Table head={["Product", "Pieces", "Amount"]}>
                {report.products.map((p, i) => (
                  <tr key={p.id ?? `${p.title}-${i}`}>
                    <td className="font-medium">{p.id ? <Link href={`/${store.slug}/products/${p.id}`} className="inline-block py-1 hover:text-brand-700 hover:underline">{p.title}</Link> : p.title}</td>
                    <td className="tabular-nums">{p.pieces}</td>
                    <td className="tabular-nums">{formatPaise(p.paise)}</td>
                  </tr>
                ))}
              </Table>
            </Card>
            <Card title="How they paid" flush>
              <ul className="divide-y divide-stone-100 text-sm">
                {report.methods.map((m) => (
                  <li key={m.method} className="flex justify-between gap-3 px-5 py-3.5">
                    <span><span className="block font-medium">{methods[m.method] ?? m.method}</span><span className="text-stone-500">{m.orders} {m.orders === 1 ? "order" : "orders"}</span></span>
                    <span className="font-medium tabular-nums">{formatPaise(m.paise)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </>
      )}
    </>
  );
}
