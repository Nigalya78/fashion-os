import { formatPaise } from "@fashionos/core";
import { getDb } from "@fashionos/db";
import { Badge, Card, EmptyState, PageHeader, Stat, StoreIcon, Table, Wordmark } from "@fashionos/ui";
import { requirePlatformAdmin } from "@/lib/auth";

const tones = { ACTIVE: "green", READ_ONLY: "amber", PAUSED: "red" } as const;

export default async function Stores() {
  await requirePlatformAdmin();
  const stores = await getDb().store.findMany({
    include: { plan: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const active = stores.filter((s) => s.status === "ACTIVE").length;
  const monthly = stores.reduce((sum, s) => sum + (s.status === "ACTIVE" ? s.plan.pricePaise : 0), 0);
  return (
    <>
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto max-w-5xl px-4 py-3 sm:px-8"><Wordmark suffix="Admin" /></div>
      </header>
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-8">
        <PageHeader title="Stores" description="The 100 newest shops on the platform." />
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Shops listed" value={stores.length} />
          <Stat label="Active" value={active} />
          <Stat label="Monthly list price" value={formatPaise(monthly)} detail="Active shops, not money collected" />
        </div>
        <Card flush>
          {stores.length === 0 ? <EmptyState icon={<StoreIcon />} title="No shops yet" /> : (
            <Table head={["Shop", "Plan", "Status", "Created", <span key="p" className="block text-right">Monthly</span>]}>
              {stores.map((store) => (
                <tr key={store.id} className="hover:bg-stone-50">
                  <td><span className="block font-semibold">{store.name}</span><span className="text-stone-500">{store.slug}</span></td>
                  <td>{store.plan.name}</td>
                  <td><Badge tone={tones[store.status]}>{store.status.toLowerCase().replace("_", " ")}</Badge></td>
                  <td className="whitespace-nowrap text-stone-500">{store.createdAt.toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}</td>
                  <td className="text-right tabular-nums">{formatPaise(store.plan.pricePaise)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </main>
    </>
  );
}
