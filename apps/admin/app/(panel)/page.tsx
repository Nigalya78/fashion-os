import { countDomainOrders, countRefundsDue, expectedMonthly, formatPaise, incomeByMonth } from "@fashionos/core";
import { getDb } from "@fashionos/db";
import { ArrowIcon, CashIcon, Card, ChartIcon, CheckIcon, ClockIcon, EmptyState, GlobeIcon, HelpIcon, PageHeader, StoreIcon, UserCheckIcon } from "@fashionos/ui";
import { Bars } from "@fashionos/ui/bars";
import Link from "next/link";
import type { ReactNode } from "react";
import { ShopTable } from "@/components/shop-table";
import { requirePlatformAdmin } from "@/lib/auth";
import { feeWhere } from "@/lib/fees";
import { monthStart } from "@/lib/format";

function StatCard({ href, label, value, detail, icon }: { href: string; label: string; value: ReactNode; detail: string; icon: ReactNode }) {
  return (
    <Link href={href} className="group rounded-xl border border-stone-200 bg-white p-4 shadow-sm transition-colors sm:p-5 hover:border-brand-200">
      <span className="flex items-start justify-between gap-3">
        <span className="text-sm text-stone-500">{label}</span>
        <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 sm:flex text-brand-600 group-hover:bg-brand-100">{icon}</span>
      </span>
      <span className="mt-1 block text-2xl font-semibold sm:text-3xl tracking-tight tabular-nums">{value}</span>
      <span className="mt-1.5 block text-xs text-stone-500">{detail}</span>
    </Link>
  );
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default async function Dashboard() {
  const admin = await requirePlatformAdmin();
  const db = getDb();
  const since = monthStart();
  // Everything is counted and added up in the database.
  const [shops, active, late, soon, newShops, users, newUsers, recent, monthly, income, waiting, domains, questions, toBuy, refunds] = await Promise.all([
    db.store.count(),
    db.store.count({ where: { status: "ACTIVE" } }),
    db.store.count({ where: feeWhere("late") }),
    db.store.count({ where: feeWhere("soon") }),
    db.store.count({ where: { createdAt: { gte: since } } }),
    db.user.count(),
    db.user.count({ where: { createdAt: { gte: since } } }),
    db.store.findMany({ include: { plan: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 6 }),
    expectedMonthly(),
    incomeByMonth(),
    db.store.count({ where: { opensOnPayment: true } }),
    db.domain.count({ where: { status: { not: "VERIFIED" } } }),
    db.helpRequest.count({ where: { answeredAt: null } }),
    countDomainOrders(),
    countRefundsDue(),
  ]);

  const [before, now] = [income.at(-2)!, income.at(-1)!];

  const attention = [
    { n: questions, href: "/requests", Icon: HelpIcon, text: count(questions, "question to answer", "questions to answer"), why: "Sellers are waiting for a reply." },
    { n: refunds, href: "/payments?show=back", Icon: CashIcon, text: count(refunds, "payment to send back", "payments to send back"), why: "Razorpay did not take it the first time." },
    { n: toBuy, href: "/domains?show=orders", Icon: GlobeIcon, text: count(toBuy, "domain to buy or send money back for", "domains to buy or send money back for"), why: "The sellers have paid already." },
    { n: late, href: "/shops?fee=late", Icon: CashIcon, text: count(late, "shop has not renewed", "shops have not renewed"), why: "Their paid time is over. Call them, or pause the shop." },
    { n: soon, href: "/shops?fee=soon", Icon: ClockIcon, text: count(soon, "shop runs out this week", "shops run out this week"), why: "They see a reminder in their dashboard." },
    { n: waiting, href: "/shops?status=WAITING", Icon: StoreIcon, text: count(waiting, "new shop has not paid", "new shops have not paid"), why: "They signed up and stopped at the payment." },
    { n: domains, href: "/domains?show=waiting", Icon: GlobeIcon, text: count(domains, "domain is not working yet", "domains are not working yet"), why: "The seller may need help with the records." },
  ].filter((item) => item.n);

  return (
    <>
      <PageHeader title={`Hello, ${admin.name.split(" ")[0]}`} description="Here is how FashionOS is doing." />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard href="/payments" label="Received this month" value={formatPaise(now.paise)} detail={`${formatPaise(before.paise)} last month`} icon={<CashIcon />} />
        <StatCard href="/plans" label="Expected a month" value={formatPaise(monthly)} detail="From the shops open now" icon={<ChartIcon />} />
        <StatCard href="/shops?status=ACTIVE" label="Open shops" value={active} detail={`${shops} in all, ${newShops} new this month`} icon={<StoreIcon />} />
        <StatCard href="/users" label="Users" value={users} detail={`${newUsers} new this month`} icon={<UserCheckIcon />} />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Card title="Received by month">
          {income.some((m) => m.paise) ? <Bars bars={income} format={formatPaise} one="payment" many="payments" />
            : <EmptyState icon={<ChartIcon />} title="No payments yet">The first payment from a shop shows up here.</EmptyState>}
        </Card>
        <Card flush title="Needs attention" className="max-lg:order-first">
          {attention.length === 0 ? <EmptyState icon={<CheckIcon />} title="All done">Nothing is waiting for you.</EmptyState> : (
            <ul className="divide-y divide-stone-100">
              {attention.map(({ href, Icon, text, why }) => (
                <li key={href}>
                  <Link href={href} className="flex items-center gap-3 px-5 py-3.5 hover:bg-stone-50">
                    <span className="flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-amber-50 text-amber-800"><Icon /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{text}</span>
                      <span className="block text-xs text-stone-500">{why}</span>
                    </span>
                    <ArrowIcon className="h-4 w-4 flex-none text-stone-400" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card flush title="Newest shops">
        {recent.length === 0 ? <EmptyState icon={<StoreIcon />} title="No shops yet" /> : <ShopTable shops={recent} />}
      </Card>

    </>
  );
}
