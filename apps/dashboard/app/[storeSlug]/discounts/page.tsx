import { formatPaise, listCoupons, PRICE_PATTERN } from "@fashionos/core";
import { Badge, Card, EmptyState, Field, PageHeader, Select, Table } from "@fashionos/ui";
import { createCouponAction, deleteCouponAction, toggleCouponAction } from "@/app/shop-actions";
import { ActionForm } from "@/components/action-form";
import { Optional } from "@/components/optional";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getMembership } from "@/lib/shop";

export default async function Discounts({ params }: { params: Promise<{ storeSlug: string }> }) {
  const user = await requireUser();
  const membership = await getMembership(user.id, (await params).storeSlug);
  if (!membership || membership.role === "STAFF") notFound();
  const { store } = membership;
  const coupons = await listCoupons(store.id);
  return (
    <>
      <PageHeader title="Discount codes" description="Shoppers type the code in their cart. Delivery is not discounted." />
      <div className="grid items-start gap-6 xl:grid-cols-[1fr_20rem]">
        <Card flush>
          {coupons.length === 0 ? (
            <EmptyState icon={<span className="text-xl font-bold">%</span>} title="No codes yet">Make one for a festival offer or for returning customers.</EmptyState>
          ) : (
            <Table head={["Code", "Saving", "Used", ""]}>
              {coupons.map((c) => (
                <tr key={c.id}>
                  <td><span className="font-mono font-semibold">{c.code}</span> {!c.isActive && <Badge>Off</Badge>}</td>
                  <td>
                    {c.type === "PERCENT" ? `${c.value}% off` : `${formatPaise(c.value)} off`}
                    {c.minOrderPaise > 0 && <span className="block text-xs text-stone-500">on {formatPaise(c.minOrderPaise)} or more</span>}
                  </td>
                  <td className="tabular-nums">{c.usedCount}{c.usageLimit !== null && ` of ${c.usageLimit}`}</td>
                  <td>
                    <div className="flex justify-end gap-1">
                      <ActionForm action={toggleCouponAction.bind(null, store.slug, c.id, !c.isActive)} submit={c.isActive ? "Turn off" : "Turn on"} variant="ghost" quiet />
                      <ActionForm action={deleteCouponAction.bind(null, store.slug, c.id)} submit="Delete" variant="danger" confirm={`Delete ${c.code}?`} quiet />
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
        <Card title="New code">
          <ActionForm action={createCouponAction.bind(null, store.slug)} submit="Create code" resetOnSave>
            <Field label="Code" name="code" required maxLength={20} placeholder="DIWALI10" autoCapitalize="characters" />
            <Select label="Kind" name="type" defaultValue="PERCENT">
              <option value="PERCENT">Percent off</option>
              <option value="FLAT">Rupees off</option>
            </Select>
            <Field label="How much" name="value" required inputMode="decimal" placeholder="10" />
            <Optional title="Limits">
              <div className="space-y-3">
                <Field label="Smallest order (₹)" name="minOrder" inputMode="decimal" pattern={PRICE_PATTERN} placeholder="Optional" />
                <Field label="Total uses allowed" name="usageLimit" inputMode="numeric" pattern="[0-9]{0,6}" placeholder="No limit" />
              </div>
            </Optional>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
