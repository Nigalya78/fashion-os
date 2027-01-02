import { feeState, formatPaise, getLimits, isId, listPlanPayments, monthlyPrice, parseProfile, photoMbUsed, RAISABLE, showMb, whatsappUrl, type Raisable } from "@fashionos/core";
import { getDb, withStore } from "@fashionos/db";
import { buttonClasses, Card, Field, PageHeader, Select, Stat, Table } from "@fashionos/ui";
import { ActionForm } from "@fashionos/ui/action-form";
import { notFound } from "next/navigation";
import { shopFeeAction, shopLimitsAction, shopPlanAction, shopStatusAction } from "@/app/actions";
import { FeeBadge, StatusBadge, statusLabels } from "@/components/shop-table";
import { listActivity } from "@/lib/activity";
import { requirePlatformAdmin } from "@/lib/auth";
import { date } from "@/lib/format";

export default async function ShopDetail({ params }: { params: Promise<{ id: string }> }) {
  await requirePlatformAdmin();
  const { id } = await params;
  if (!isId(id)) notFound();
  const shop = await getDb().store.findUnique({
    where: { id },
    include: {
      plan: true,
      memberships: { include: { user: { select: { name: true, email: true } } }, orderBy: { createdAt: "asc" }, take: 200 },
      _count: { select: { memberships: true } },
    },
  });
  if (!shop) notFound();
  // Counts only: the admin panel does not show a shop's customers or orders.
  const [[products, onSale, orders, lastOrder], plans, history, photoMb, payments] = await Promise.all([
    withStore(shop.id, async (tx) => [
      await tx.product.count(),
      await tx.product.count({ where: { status: "ACTIVE" } }),
      await tx.order.count(),
      await tx.order.findFirst({ orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    ] as const),
    getDb().plan.findMany({ orderBy: { pricePaise: "asc" } }),
    listActivity({ storeId: shop.id }, 10),
    photoMbUsed(shop.id),
    listPlanPayments(shop.id, 6),
  ]);
  const profile = parseProfile(shop.profile);
  const phone = profile.whatsapp || profile.phone;
  const owner = shop.memberships.find((m) => m.role === "OWNER")?.user;
  const overrides = shop.planOverrides as Partial<Record<Raisable, number>>;
  const limits = getLimits(shop);
  const planLimits = getLimits({ plan: shop.plan, planOverrides: {} });
  const setup = [
    ["Has a product on sale", onSale > 0],
    ["Added a phone or WhatsApp number", !!phone],
    ["Set the delivery charge", (shop.shipping as { flatPaise?: number }).flatPaise !== undefined],
    ["Added a logo or picture", !!(profile.logoKey || profile.bannerKey)],
    ["Received an order", orders > 0],
  ] as const;

  return (
    <>
      <PageHeader title={shop.name} description={`${shop.slug} · opened ${date(shop.createdAt)}`} actions={<StatusBadge status={shop.status} />} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Plan" value={shop.plan.name} detail={`${formatPaise(monthlyPrice(shop))} a month`} />
        <Stat label="Products" value={products} detail={`${onSale} on sale, of ${limits.products} allowed`} />
        <Stat label="Orders" value={orders} detail={lastOrder ? `Last on ${date(lastOrder.createdAt)}` : "None yet"} />
        <Stat label="Photos" value={showMb(photoMb)} detail={limits.photoMb === -1 ? "No limit" : `of ${showMb(limits.photoMb)} allowed`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Getting started" description={`${setup.filter(([, done]) => done).length} of ${setup.length} done`}>
          <ul className="space-y-2 text-sm">
            {setup.map(([label, done]) => (
              <li key={label} className={done ? "text-stone-500" : "font-semibold text-amber-800"}>{done ? "✓" : "○"} {label}</li>
            ))}
          </ul>
        </Card>
        <Card title="Reach the seller">
          <p className="text-sm font-semibold">{owner?.name ?? "No owner"}</p>
          <p className="break-all text-sm text-stone-500">{owner?.email}</p>
          {phone && <p className="mt-1 text-sm text-stone-500">{phone}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {phone && <a href={whatsappUrl(phone, `Hello ${owner?.name ?? shop.name}, this is FashionOS support.`)} target="_blank" rel="noreferrer" className={buttonClasses()}>WhatsApp</a>}
            {phone && <a href={`tel:${phone}`} className={buttonClasses("secondary")}>Call</a>}
            {owner && <a href={`mailto:${owner.email}`} className={buttonClasses("secondary")}>Email</a>}
          </div>
        </Card>
        <Card title="Status" description="Read-only: the shop stays open but cannot be edited. Paused: shoppers cannot see it.">
          <ActionForm action={shopStatusAction.bind(null, shop.id)} submit="Change status" confirm={`Change the status of ${shop.name}?`} resetOnSave>
            <Select key={shop.status} label="New status" name="status" defaultValue={shop.status}>
              {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
            <Field label="Why" name="reason" maxLength={200} hint="Needed unless the shop is being made active." />
          </ActionForm>
        </Card>
        <Card title="Plan" description="Moving packs ends any locked price. It does not change how long the shop has paid for.">
          <ActionForm action={shopPlanAction.bind(null, shop.id)} submit="Change plan" confirm={`Change the plan of ${shop.name}?`}>
            <Select label="Plan" name="planId" defaultValue={shop.planId}>
              {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}, {formatPaise(plan.pricePaise)} a month</option>)}
            </Select>
          </ActionForm>
        </Card>
      </div>
      <Card title="Monthly fee" description={shop.paidUntil ? `Paid until ${date(shop.paidUntil)}` : "Nothing paid yet"}>
        <p className="mb-4"><FeeBadge state={feeState(shop.paidUntil)} /></p>
        {payments.length > 0 && (
          <ul className="mb-5 space-y-1 text-sm text-stone-600">
            {payments.map((p) => <li key={p.id} className="break-words">{date(p.paidAt!)}: {p.amountPaise ? formatPaise(p.amountPaise) : "free"}, {p.plan && `${p.plan.name}, `}{p.months === 0 ? "moved up" : p.months === 1 ? "1 month" : `${p.months} months`}. {p.note || `Razorpay ${p.providerPaymentId}`}</li>)}
          </ul>
        )}
        <ActionForm action={shopFeeAction.bind(null, shop.id)} submit="Add months" confirm={`Add paid time to ${shop.name}?`} resetOnSave>
          <p className="text-sm text-stone-500">For money that came another way, or a free period. Online payments are added by themselves.</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Months" name="months" type="number" min={1} max={12} defaultValue={1} required />
            <Field label="Amount received, ₹" name="amount" inputMode="decimal" maxLength={12} placeholder="0 if free" />
            <Field label="How it was paid, or why it is free" name="note" maxLength={200} required />
          </div>
        </ActionForm>
      </Card>
      <Card title="Extra room for this shop" description="Leave a box blank to use what the plan allows.">
        <ActionForm action={shopLimitsAction.bind(null, shop.id)} submit="Save limits">
          <div className="grid gap-4 sm:grid-cols-2">
            {(Object.entries(RAISABLE) as [Raisable, string][]).map(([name, label]) => (
              <Field key={name} label={label} name={name} type="number" min={0} max={100000} defaultValue={overrides[name] ?? ""}
                placeholder={`Plan: ${planLimits[name] === -1 ? "no limit" : planLimits[name]}`} />
            ))}
          </div>
        </ActionForm>
      </Card>
      <Card flush title="History">
        <Table head={["When", "What", "By"]}>
          {history.entries.map((e) => (
            <tr key={e.id}>
              <td className="whitespace-nowrap text-stone-500">{date(e.createdAt)}</td>
              <td>{e.what}</td>
              <td className="text-stone-500">{e.who}</td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card flush title="People" description={shop._count.memberships > shop.memberships.length
        ? `Showing the first ${shop.memberships.length} of ${shop._count.memberships}.` : undefined}>
        <Table head={["Name", "Email", "Role"]}>
          {shop.memberships.map((member) => (
            <tr key={member.id}>
              <td className="font-semibold">{member.user.name}</td>
              <td>{member.user.email}</td>
              <td className="capitalize">{member.role.toLowerCase()}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  );
}
