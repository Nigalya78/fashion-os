import { formatPaise, showMb } from "@fashionos/core";
import { getDb } from "@fashionos/db";
import { Badge, Card, PageHeader } from "@fashionos/ui";
import { requirePlatformAdmin } from "@/lib/auth";

// Only what a plan really changes. The rest of its settings are for features not built yet.
const limitLabels: Record<string, string> = {
  products: "Products",
  categories: "Categories",
  variantsPerProduct: "Sizes and colours per product",
  staffLogins: "Staff logins",
  photoMb: "Photo storage",
  fullReports: "Full reports",
};

const show = (value: unknown) => (value === true ? "Yes" : value === false ? "No" : value === -1 ? "All" : String(value));

export default async function Plans() {
  await requirePlatformAdmin();
  const plans = await getDb().plan.findMany({ include: { _count: { select: { stores: true } } }, orderBy: { pricePaise: "asc" } });
  return (
    <>
      <PageHeader title="Plans" description="What each plan includes. Plans are set up in the database seed." />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {plans.map((plan) => (
          <Card key={plan.id} title={plan.name} description={`${formatPaise(plan.pricePaise)} a month`}>
            <p className="mb-4 flex items-center gap-2 text-sm">
              <span className="font-semibold tabular-nums">{plan._count.stores}</span> {plan._count.stores === 1 ? "shop" : "shops"}
              {!plan.isPublic && <Badge tone="amber">Not offered publicly</Badge>}
            </p>
            <dl className="space-y-2 border-t border-stone-100 pt-4 text-sm">
              {Object.entries(plan.limits as Record<string, unknown>).filter(([key]) => limitLabels[key]).map(([key, value]) => (
                <div key={key} className="flex justify-between">
                  <dt className="text-stone-500">{limitLabels[key]}</dt>
                  <dd className="font-medium">{key === "photoMb" && typeof value === "number" && value > 0 ? showMb(value) : show(value)}</dd>
                </div>
              ))}
            </dl>
          </Card>
        ))}
      </div>
    </>
  );
}
