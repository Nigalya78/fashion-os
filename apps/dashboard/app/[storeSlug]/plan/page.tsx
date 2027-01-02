import { addMonths, billingReady, feeFor, feeState, formatPaise, getLimits, hasOpenPlanPayment, listPlanPayments, monthlyPrice, PAY_MONTHS, showMb } from "@fashionos/core";
import { Badge, buttonClasses, Card, PageHeader, Table } from "@fashionos/ui";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { date } from "@/lib/format";
import { getAnyMembership } from "@/lib/shop";

const states = { new: ["neutral", "Not paid yet"], paid: ["green", "Paid"], soon: ["amber", "Ends soon"], late: ["red", "Payment due"] } as const;

export default async function Plan({ params, searchParams }: { params: Promise<{ storeSlug: string }>; searchParams: Promise<{ paid?: string }> }) {
  const user = await requireUser();
  const membership = await getAnyMembership(user.id, (await params).storeSlug);
  if (!membership || membership.role !== "OWNER") notFound();
  const { store } = membership;
  const [payments, { paid }, open] = await Promise.all([listPlanPayments(store.id), searchParams, hasOpenPlanPayment(store.id)]);
  const limits = getLimits(store);
  const [tone, label] = states[feeState(store.paidUntil)];
  const now = new Date();
  const start = store.paidUntil && store.paidUntil > now ? store.paidUntil : now;
  const room = (count: number, what: string) => (count === -1 ? `Unlimited ${what}` : `${count} ${what}`);
  return (
    <>
      <PageHeader title={store.opensOnPayment ? "Pay to open your shop" : "Your plan"} description={store.opensOnPayment ? `${store.name} opens as soon as your payment arrives. Then you add your products.` : "What you pay FashionOS for your shop."} />
      {paid === "1" && <p role="status" className="max-w-2xl rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">Thank you. Your payment has arrived.</p>}
      {paid === "0" && <p role="status" className="max-w-2xl rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Your payment has not arrived yet. If you have paid, it can take a few minutes. Do not pay twice.</p>}
      <Card title={store.plan.name} className="max-w-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p><span className="text-2xl font-bold">{formatPaise(monthlyPrice(store, start))}</span> <span className="text-stone-500">a month</span></p>
          <Badge tone={tone}>{label}</Badge>
        </div>
        {store.paidUntil && <p className="mt-2 text-sm">{store.paidUntil > now ? "Paid until" : "The time you paid for ended on"} <strong>{date(store.paidUntil)}</strong>.</p>}
        <p className="mt-2 text-sm text-stone-500">{[room(limits.products, "products"), limits.photoMb === -1 ? "unlimited photos" : `${showMb(limits.photoMb)} for photos`, room(limits.staffLogins, limits.staffLogins === 1 ? "staff login" : "staff logins")].join(" · ")}</p>
      </Card>
      {monthlyPrice(store, start) > 0 && (billingReady() ? (
        <Card title={store.paidUntil && store.paidUntil > now ? "Pay for more time" : "Pay monthly or yearly"} description="You pay ahead. Nothing is taken by itself." className="max-w-2xl">
          <form action={`/${store.slug}/plan/pay`} method="get" className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {PAY_MONTHS.map((months, i) => (
                <label key={months} className="flex cursor-pointer gap-3 rounded-lg border border-stone-300 p-4 text-sm has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
                  <input type="radio" name="months" value={months} defaultChecked={i === 0} className="mt-0.5 h-4 w-4 flex-none accent-brand-600" />
                  <span><span className="block font-semibold">{months === 1 ? "Monthly" : "Yearly"}, {formatPaise(feeFor(store, months, now))}</span><span className="block text-stone-500">Until {date(addMonths(start, months))}</span></span>
                </label>
              ))}
            </div>
            <button className={buttonClasses()}>Pay online</button>
            {/* A full page load, so the notice above is up to date too. */}
            {open && <p className="text-sm text-stone-500">Already paid, but not shown here? <a href={`/${store.slug}/plan/done`} className="inline-block py-1 font-semibold text-brand-700 hover:underline">Check my payment</a></p>}
          </form>
        </Card>
      ) : <p className="max-w-2xl text-sm text-stone-500">FashionOS will tell you how to pay. Your shop stays open.</p>)}
      {payments.length > 0 && (
        <Card flush title="What you paid" className="max-w-2xl">
          <Table head={["Date", "For", "Amount"]}>
            {payments.map((p) => (
              <tr key={p.id}>
                <td className="whitespace-nowrap">{date(p.paidAt!)}</td>
                <td>{p.months === 1 ? "1 month" : `${p.months} months`}, until {date(p.untilDate!)}{p.providerPaymentId && <span className="block break-all text-xs text-stone-500">Razorpay {p.providerPaymentId}</span>}</td>
                <td className="text-right tabular-nums">{p.amountPaise ? formatPaise(p.amountPaise) : "Free"}</td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </>
  );
}
