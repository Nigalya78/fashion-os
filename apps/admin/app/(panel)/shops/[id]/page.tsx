import { feeState, formatPaise, getLimits, isId, listPlanPayments, monthlyPrice, parseProfile, photoMbUsed, RAISABLE, shopUrl, showMb, todayInIndia, whatsappUrl, type Raisable } from "@fashionos/core";
import { getDb, withStore } from "@fashionos/db";
import { buttonClasses, Card, Field, PageHeader, Select, Stat, Table, TextArea } from "@fashionos/ui";
import { ActionForm } from "@fashionos/ui/action-form";
import Link from "next/link";
import { notFound } from "next/navigation";
import { giveShopAction, paidUntilAction, refundPaymentAction, shopFeeAction, shopIdentityAction, shopLimitsAction, shopNoteAction, shopPlanAction, shopStatusAction } from "@/app/actions";
import { FeeBadge, StatusBadge, statusLabels } from "@/components/shop-table";
import { Refund } from "@/components/refund";
import { ShopProducts } from "@/components/shop-products";
import { Tabs } from "@/components/tabs";
import { listActivity } from "@/lib/activity";
import { requirePlatformAdmin } from "@/lib/auth";
import { date, paidFor, queryText } from "@/lib/format";

const tabNames = ["", "products", "billing", "manage", "history"];

export default async function ShopDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePlatformAdmin();
  const { id } = await params;
  const asked = await searchParams;
  const tab = tabNames.find((t) => t === asked.tab) ?? "";
  if (!isId(id)) notFound();
  const shop = await getDb().store.findUnique({
    where: { id },
    include: {
      plan: true,
      memberships: { include: { user: { select: { id: true, name: true, email: true } } }, orderBy: { createdAt: "asc" }, take: 200 },
      _count: { select: { memberships: true } },
    },
  });
  if (!shop) notFound();
  // Counts only: the admin panel does not show a shop's customers or orders. Each tab asks for what it shows.
  const [[products, onSale, orders, lastOrder], plans, history, photoMb, payments] = await Promise.all([
    withStore(shop.id, async (tx) => [
      await tx.product.count(),
      await tx.product.count({ where: { status: "ACTIVE" } }),
      await tx.order.count(),
      await tx.order.findFirst({ orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    ] as const),
    tab === "billing" ? getDb().plan.findMany({ orderBy: { pricePaise: "asc" } }) : [],
    tab === "history" ? listActivity({ storeId: shop.id }, 30) : { entries: [] },
    photoMbUsed(shop.id),
    tab === "billing" ? listPlanPayments(shop.id, 12) : [],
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
      <PageHeader title={shop.name} description={`${shop.domain || shop.slug} · opened ${date(shop.createdAt)}`}
        actions={<><StatusBadge status={shop.status} waiting={shop.opensOnPayment} /><a href={shopUrl(shop.slug, shop.domain)} target="_blank" rel="noreferrer" className={buttonClasses("secondary")}>View shop</a></>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Plan" value={shop.plan.name} detail={`${formatPaise(monthlyPrice(shop))} a month`} />
        <Stat label="Products" value={products} detail={`${onSale} on sale, of ${limits.products} allowed`} />
        <Stat label="Orders" value={orders} detail={lastOrder ? `Last on ${date(lastOrder.createdAt)}` : "None yet"} />
        <Stat label="Photos" value={showMb(photoMb)} detail={limits.photoMb === -1 ? "No limit" : `of ${showMb(limits.photoMb)} allowed`} />
      </div>
      <Tabs label="Shop" name="tab" value={tab} tabs={[["", "Overview"], ["products", "Products", products], ["billing", "Plan and payments"], ["manage", "Manage"], ["history", "History"]]} />
      {tab === "" && (
        <>
          <div className="grid items-start gap-4 lg:grid-cols-2">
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
          </div>
          <Card flush title="People" description={shop._count.memberships > shop.memberships.length
            ? `Showing the first ${shop.memberships.length} of ${shop._count.memberships}.` : undefined}>
            <Table head={["Name", "Email", "Role"]}>
              {shop.memberships.map((member) => (
                <tr key={member.id}>
                  <td><Link href={`/users/${member.user.id}`} className="inline-block py-1 font-semibold text-brand-700 hover:underline">{member.user.name}</Link></td>
                  <td>{member.user.email}</td>
                  <td className="capitalize">{member.role.toLowerCase()}</td>
                </tr>
              ))}
            </Table>
          </Card>
        </>
      )}
      {tab === "products" && <ShopProducts shop={shop} q={queryText(asked.q)} cursor={isId(asked.cursor) ? asked.cursor : undefined} />}
      {tab === "billing" && (
        <>
        <div className="grid items-start gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Card title="Monthly fee" description={shop.paidUntil ? `Paid until ${date(shop.paidUntil)}` : "Nothing paid yet"}>
            <p className="mb-4"><FeeBadge state={feeState(shop.paidUntil)} /></p>
            <ActionForm action={shopFeeAction.bind(null, shop.id)} submit="Add months" confirm={`Add paid time to ${shop.name}?`} resetOnSave>
              <p className="text-sm text-stone-500">For money that came another way, or a free period. Online payments are added by themselves.</p>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Months" name="months" type="number" min={1} max={12} defaultValue={1} required />
                <Field label="Amount received, ₹" name="amount" inputMode="decimal" maxLength={12} placeholder="0 if free" />
                <Field label="How, or why free" name="note" maxLength={200} required />
              </div>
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
        {!shop.opensOnPayment && (
          <Card title="Correct the date" description="For a mistake. No money is written down.">
            <ActionForm key={shop.paidUntil?.getTime()} action={paidUntilAction.bind(null, shop.id)} submit="Save date" variant="secondary" confirm={`Change until when ${shop.name} has paid?`}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Paid until" name="day" type="date" required defaultValue={shop.paidUntil ? todayInIndia(shop.paidUntil) : ""} />
                <Field label="Why" name="reason" required maxLength={200} />
              </div>
            </ActionForm>
          </Card>
        )}
        {payments.length > 0 && (
          <Card flush title="What they paid">
            <Table head={["Date", "For", "How", <span key="n" className="block text-right">Amount</span>, <span key="a" className="sr-only">Send back</span>]}>
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="whitespace-nowrap">{date(p.paidAt!)}</td>
                  <td>{paidFor(p)}{p.untilDate && <span className="block text-xs text-stone-500">until {date(p.untilDate)}</span>}</td>
                  <td className="break-all">{p.note || <span className="text-stone-500">Razorpay {p.providerPaymentId}</span>}</td>
                  <td className="text-right font-semibold tabular-nums">{p.amountPaise ? formatPaise(p.amountPaise) : "Free"}</td>
                  <td>{p.providerPaymentId && <Refund action={refundPaymentAction.bind(null, p.id)} label="Send back" confirm={`Send ${formatPaise(p.amountPaise)} back to ${shop.name}? ${p.months ? "The time it paid for is taken off." : "The shop stays on its plan: change that here too."}`} />}</td>
                </tr>
              ))}
            </Table>
          </Card>
        )}
        </>
      )}
      {tab === "manage" && (
        <>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Card title="Status" description="Read-only: the shop stays open but cannot be edited. Paused: shoppers cannot see it.">
              <ActionForm action={shopStatusAction.bind(null, shop.id)} submit="Change status" confirm={`Change the status of ${shop.name}?`} resetOnSave>
                <Select key={shop.status} label="New status" name="status" defaultValue={shop.status}>
                  {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </Select>
                <Field label="Why" name="reason" maxLength={200} hint="Needed unless the shop is being made active." />
              </ActionForm>
            </Card>
            <Card title="Name and web address" description="For a seller who made a mistake. The old address stops working at once, so links they shared break.">
              <ActionForm action={shopIdentityAction.bind(null, shop.id)} submit="Save name and address" confirm={`Change the name or address of ${shop.name}? Tell the seller first.`}>
                <Field label="Shop name" name="name" required maxLength={80} defaultValue={shop.name} />
                <Field label="Web address" name="slug" required maxLength={40} defaultValue={shop.slug} hint={`.${process.env.ROOT_DOMAIN ?? "localhost"} comes after it`} />
              </ActionForm>
            </Card>
          </div>
          <Card title="Give the shop to somebody else" description="For a sale, or an owner who cannot get in. The new owner needs an account first. Check with both people.">
            <ActionForm key={owner?.id} action={giveShopAction.bind(null, shop.id)} submit="Change owner" variant="secondary" confirm={`Give ${shop.name} to a new owner? They get the whole shop, its orders and its customers.`}>
              <Field label="Email of the new owner" name="email" type="email" required maxLength={254} autoComplete="off" />
              <label className="flex items-center gap-2 py-1 text-sm font-medium"><input type="checkbox" name="keep" defaultChecked className="h-4 w-4 accent-brand-600" /> {owner?.name ?? "The old owner"} stays as a manager</label>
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
        </>
      )}
      {tab === "history" && (
        <>
          <Card title="Add a note" description="For other staff. The seller never sees it.">
            <ActionForm action={shopNoteAction.bind(null, shop.id)} submit="Add note" resetOnSave quiet>
              <TextArea label="Note" name="note" rows={2} required maxLength={500} placeholder="Called about the late payment. Will pay on Friday." />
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
        </>
      )}
    </>
  );
}
