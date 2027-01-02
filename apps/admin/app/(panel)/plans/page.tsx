import { formatPaise, getLimits, RAISABLE, showMb, type Raisable } from "@fashionos/core";
import { getDb } from "@fashionos/db";
import { Badge, Card, Field, PageHeader } from "@fashionos/ui";
import { ActionForm } from "@fashionos/ui/action-form";
import { newPlanAction, planAction } from "@/app/actions";
import { requirePlatformAdmin } from "@/lib/auth";

const names: Record<Raisable, string> = { products: "Products", categories: "Categories", variantsPerProduct: "Choices per product", staffLogins: "Staff logins", photoMb: "Room for photos" };
const keys = Object.keys(names) as Raisable[];
const check = "flex items-center gap-2 py-1 text-sm font-medium [&_input]:h-4 [&_input]:w-4 [&_input]:accent-brand-600";

function PlanFields({ plan }: { plan?: { name: string; pricePaise: number; limits: unknown; isPublic: boolean } }) {
  const limits = plan && getLimits({ plan, planOverrides: {} });
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" name="name" required maxLength={40} defaultValue={plan?.name} />
        <Field label="Price a month, ₹" name="price" required inputMode="decimal" maxLength={10} defaultValue={plan && plan.pricePaise / 100} />
        {keys.map((key) => (
          <Field key={key} label={RAISABLE[key]} name={key} type="number" min={0} max={100000} defaultValue={!limits || limits[key] === -1 ? "" : limits[key]} placeholder="No limit" />
        ))}
      </div>
      <div>
        <label className={check}><input type="checkbox" name="fullReports" defaultChecked={limits?.fullReports} /> Reports for 12 months</label>
        <label className={check}><input type="checkbox" name="isPublic" defaultChecked={plan?.isPublic} /> Offer it to sellers</label>
      </div>
    </>
  );
}

export default async function Plans() {
  await requirePlatformAdmin();
  const plans = await getDb().plan.findMany({ include: { _count: { select: { stores: true } } }, orderBy: [{ isPublic: "desc" }, { pricePaise: "asc" }] });
  return (
    <>
      <PageHeader title="Plans" description="What sellers can choose, and what they pay." />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {plans.map((plan) => {
          const limits = getLimits({ plan, planOverrides: {} });
          return (
            <Card key={plan.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{plan.name}</h2>
                  <p className="mt-1"><span className="text-3xl font-semibold tracking-tight">{formatPaise(plan.pricePaise)}</span> <span className="text-sm text-stone-500">a month</span></p>
                </div>
                <Badge tone={plan.isPublic ? "green" : "neutral"}>{plan.isPublic ? "Offered" : "Not offered"}</Badge>
              </div>
              <p className="mt-2 text-sm text-stone-500">{plan._count.stores} {plan._count.stores === 1 ? "shop is" : "shops are"} on this plan</p>
              <dl className="mt-4 space-y-2 border-t border-stone-100 pt-4 text-sm">
                {keys.map((key) => (
                  <div key={key} className="flex justify-between gap-4">
                    <dt className="text-stone-500">{names[key]}</dt>
                    <dd className="font-medium tabular-nums">{limits[key] === -1 ? "No limit" : key === "photoMb" ? showMb(limits[key]) : limits[key].toLocaleString("en-IN")}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-4"><dt className="text-stone-500">Reports</dt><dd className="font-medium">{limits.fullReports ? "12 months" : "30 days"}</dd></div>
              </dl>
              <details className="mt-4 border-t border-stone-100 pt-3">
                <summary className="cursor-pointer py-1 text-sm font-semibold text-brand-700">Change this plan</summary>
                <ActionForm action={planAction.bind(null, plan.id)} submit="Save plan" className="mt-3 space-y-4"
                  confirm={`Save changes to ${plan.name}? A new price counts from each shop's next payment. New limits count at once.`}>
                  <PlanFields plan={plan} />
                </ActionForm>
              </details>
            </Card>
          );
        })}
        <Card title="New plan" description="Sellers can choose it once it is offered. A blank limit means no limit.">
          <details>
            <summary className="cursor-pointer py-1 text-sm font-semibold text-brand-700">Add a plan</summary>
            <ActionForm action={newPlanAction} submit="Add plan" className="mt-3 space-y-4" resetOnSave><PlanFields /></ActionForm>
          </details>
        </Card>
      </div>
    </>
  );
}
