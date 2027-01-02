import { formatPaise, monthlyPrice } from "@fashionos/core";
import { getDb } from "@fashionos/db";
import { ArrowIcon, CashIcon, Card, EmptyState, PageHeader, StoreIcon, UserCheckIcon } from "@fashionos/ui";
import Link from "next/link";
import type { ReactNode } from "react";
import { feeLabels, ShopTable, statusLabels } from "@/components/shop-table";
import { requirePlatformAdmin } from "@/lib/auth";
import { feeWhere } from "@/lib/fees";
import { monthStart } from "@/lib/format";

function StatCard({ href, label, value, detail, icon, accent }: {
  href: string; label: string; value: ReactNode; detail: string; icon: ReactNode; accent: string;
}) {
  return (
    <Link href={href} className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm hover:shadow-md">
      <span className="flex items-start justify-between gap-3">
        <span>
          <span className="block text-xs font-semibold uppercase tracking-wider text-stone-500">{label}</span>
          <span className="mt-1 block text-2xl font-bold tabular-nums">{value}</span>
        </span>
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white ${accent}`}>{icon}</span>
      </span>
      <span className="mt-3 block text-xs text-stone-500">{detail}</span>
    </Link>
  );
}

const feeStates = ["late", "soon", "paid", "new"] as const;

export default async function Dashboard() {
  await requirePlatformAdmin();
  const db = getDb();
  const since = monthStart();
  // Counts and groups run in the database. Prices are summed here because a shop can have a locked one.
  const [groups, plans, newShops, users, newUsers, recent, paying, collected, ...fees] = await Promise.all([
    db.store.groupBy({ by: ["planId", "status"], _count: { _all: true } }),
    db.plan.findMany(),
    db.store.count({ where: { createdAt: { gte: since } } }),
    db.user.count(),
    db.user.count({ where: { createdAt: { gte: since } } }),
    db.store.findMany({ include: { plan: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 6 }),
    db.store.findMany({ where: { status: "ACTIVE" }, select: { planOverrides: true, plan: { select: { pricePaise: true } } } }),
    db.planPayment.aggregate({ where: { status: "PAID", paidAt: { gte: since } }, _sum: { amountPaise: true } }),
    ...feeStates.map((state) => db.store.count({ where: feeWhere(state) })),
  ]);

  const sum = (match: (g: (typeof groups)[number]) => boolean) =>
    groups.filter(match).reduce((total, g) => total + g._count._all, 0);
  const shops = sum(() => true);
  const active = sum((g) => g.status === "ACTIVE");
  const monthly = paying.reduce((total, shop) => total + monthlyPrice(shop), 0);

  return (
    <>
      <PageHeader title="Dashboard" description="The whole platform at a glance." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard href="/shops" label="Shops" value={shops} detail={`${newShops} new this month`} icon={<StoreIcon />} accent="bg-brand-600" />
        <StatCard href="/shops?status=ACTIVE" label="Active shops" value={active} detail={`${shops - active} read-only or paused`} icon={<ArrowIcon />} accent="bg-emerald-600" />
        <StatCard href="/users" label="Users" value={users} detail={`${newUsers} new this month`} icon={<UserCheckIcon />} accent="bg-blue-600" />
        <StatCard href="/plans" label="Monthly list price" value={formatPaise(monthly)} detail={`${formatPaise(collected._sum.amountPaise ?? 0)} received this month`} icon={<CashIcon />} accent="bg-amber-600" />
      </div>

      <Card flush title="Newest shops">
        {recent.length === 0 ? <EmptyState icon={<StoreIcon />} title="No shops yet" /> : <ShopTable shops={recent} />}
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Monthly fee">
          <ul className="space-y-3 text-sm">
            {feeStates.map((state, i) => (
              <li key={state} className="flex justify-between">
                <Link href={`/shops?fee=${state}`} className="inline-block py-1 hover:underline">{feeLabels[state]}</Link>
                <span className="font-semibold tabular-nums">{fees[i]}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Shops by status">
          <ul className="space-y-3 text-sm">
            {(Object.keys(statusLabels) as (keyof typeof statusLabels)[]).map((status) => (
              <li key={status} className="flex justify-between">
                <Link href={`/shops?status=${status}`} className="inline-block py-1 hover:underline">{statusLabels[status]}</Link>
                <span className="font-semibold tabular-nums">{sum((g) => g.status === status)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Shops by plan">
          <ul className="space-y-3 text-sm">
            {plans.sort((a, b) => a.pricePaise - b.pricePaise).map((plan) => (
              <li key={plan.id} className="flex justify-between">
                <span>{plan.name}</span>
                <span className="font-semibold tabular-nums">{sum((g) => g.planId === plan.id)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
