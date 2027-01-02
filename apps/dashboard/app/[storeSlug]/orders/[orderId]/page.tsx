import { expireUnpaid, formatPaise, getFreshOrder, PAY_MINUTES, whatsappUrl } from "@fashionos/core";
import { BackIcon, Badge, buttonClasses, Card, CheckIcon, Field, PageHeader } from "@fashionos/ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { answerReturnAction, refundAction, setTrackingAction, updateStatusAction } from "@/app/order-actions";
import { ActionForm } from "@/components/action-form";
import { PrintButton } from "@/components/print-button";
import { actionLabels, formatDate, nextStatuses, paidQuestion, returnLabels, statusLabels, statusTones } from "@/lib/order-labels";
import { requireShopPage } from "@/lib/shop";

const steps = ["CONFIRMED", "PACKED", "SHIPPED", "DELIVERED"] as const;

export default async function OrderDetail({ params }: { params: Promise<{ storeSlug: string; orderId: string }> }) {
  const store = await requireShopPage(params);
  const order = await getFreshOrder(store.id, (await params).orderId);
  if (!order) notFound();
  after(() => expireUnpaid(store.id));
  const to = order.shippingAddress as Record<string, string>;
  const upi = order.paymentMethod === "UPI";
  const online = order.paymentMethod === "RAZORPAY";
  const unpaid = order.status === "PENDING_PAYMENT";
  const reached = steps.findIndex((s) => s === order.status);

  return (
    <>
      <Link href={`/${store.slug}/orders`} className="inline-flex items-center gap-1.5 py-1.5 text-sm text-stone-500 hover:text-stone-900">
        <BackIcon className="h-4 w-4" /> Orders
      </Link>
      <PageHeader title={`Order #${order.number}`} description={formatDate(order.createdAt)}
        actions={<>
          <a href={whatsappUrl(to.phone!, `Hello ${to.name}, your order #${order.number} from ${store.name} (${formatPaise(order.totalPaise)}) is ${statusLabels[order.status].toLowerCase()}.${order.trackingCode && order.status === "SHIPPED" ? ` Sent with ${order.courier || "courier"}, tracking number ${order.trackingCode}.` : ""}`)}
            target="_blank" rel="noreferrer" className={buttonClasses("secondary", "print:hidden")}>Message on WhatsApp</a>
          <span className="print:hidden"><PrintButton /></span>
          {nextStatuses(order).map((next) => (
            <ActionForm className="print:hidden" key={next} action={updateStatusAction.bind(null, store.slug, order.id, next)}
              submit={actionLabels[next as keyof typeof actionLabels]} variant={next === "CANCELLED" ? "danger" : "primary"}
              confirm={next === "CANCELLED" ? `Cancel this order? The items go back into stock.${order.paidAt || order.paymentRef ? online ? " You can send the money back on this page next." : ` If the customer has paid, send ${formatPaise(order.totalPaise)} back yourself.` : ""}`
                : next === "CONFIRMED" ? paidQuestion(order.number, formatPaise(order.totalPaise)) : undefined} />
          ))}
        </>} />

      {reached >= 0 ? (
        <ol aria-label="Progress" className="grid grid-cols-4 gap-2">
          {steps.map((step, i) => (
            <li key={step} aria-current={i === reached ? "step" : undefined}
              className={`border-t-4 pt-2 text-sm font-medium ${i <= reached ? "border-brand-600 text-stone-900" : "border-stone-200 text-stone-500"}`}>
              <span className="flex items-center gap-1">{i <= reached && <CheckIcon className="h-4 w-4 text-brand-600" />}{statusLabels[step]}</span>
            </li>
          ))}
        </ol>
      ) : <Badge tone={statusTones[order.status]}>{statusLabels[order.status]}</Badge>}

      {upi && order.totalPaise > 0 && !(order.status === "CANCELLED" && !order.paymentRef && !order.paidAt) && (
        <Card title={order.paidAt ? "Paid by UPI" : order.paymentRef ? "Customer says they have paid" : "Waiting for the customer to pay"}>
          <p className="text-sm text-stone-600">
            {order.paymentRef && <>Reference number <strong className="select-all break-all font-mono text-stone-900">{order.paymentRef}</strong>. </>}
            {order.paidAt ? `You marked ${formatPaise(order.totalPaise)} as received on ${formatDate(order.paidAt)}.`
              : unpaid ? `Look for ${formatPaise(order.totalPaise)} in your own bank or UPI app, then press Payment received. The items are kept aside until then.` : ""}
          </p>
        </Card>
      )}

      {online && (order.paidAt || unpaid) && (
        <Card title={order.refundRef ? "Money sent back" : order.status === "CANCELLED" ? "Send the money back" : order.paidAt ? "Paid online" : "Waiting for the customer to pay"}>
          <div className="space-y-4 text-sm text-stone-600">
            <p>
              {order.refundRef ? <>{formatPaise(order.refundPaise)} is on its way to the customer. Banks take 5 to 7 working days. Razorpay refund <strong className="select-all break-all font-mono text-stone-900">{order.refundRef}</strong></>
                : order.status === "CANCELLED" ? `The customer paid ${formatPaise(order.totalPaise)} on ${formatDate(order.paidAt!)}. It goes back the way they paid.`
                : order.paidAt ? `Razorpay received ${formatPaise(order.totalPaise)} on ${formatDate(order.paidAt)}.`
                : `The items are kept aside for ${PAY_MINUTES} minutes. This changes by itself when the payment arrives, and the order is cancelled if it does not.`}
            </p>
            {order.status === "CANCELLED" && !order.refundRef && (
              <ActionForm action={refundAction.bind(null, store.slug, order.id)} submit="Send money back" className="max-w-xs space-y-3 print:hidden" quiet confirm="Send this money back to the customer? This cannot be undone.">
                <Field label="Amount in rupees" name="amount" required inputMode="decimal" maxLength={12} readOnly={order.refundPaise > 0} defaultValue={((order.refundPaise || order.totalPaise) / 100).toString()}
                  hint={order.refundPaise ? "The first try got no answer. Trying again cannot send it twice." : "Less if you keep the delivery charge."} />
              </ActionForm>
            )}
          </div>
        </Card>
      )}

      {order.returnStatus && (
        <Card title={returnLabels[order.returnStatus]}>
          <p className="whitespace-pre-line break-words text-sm text-stone-600">{order.returnReason}</p>
          <div className="mt-4 flex flex-wrap gap-3 print:hidden">
            {order.returnStatus === "REQUESTED" && (
              <>
                <ActionForm action={answerReturnAction.bind(null, store.slug, order.id, "APPROVED")} submit="Accept return" quiet />
                <ActionForm action={answerReturnAction.bind(null, store.slug, order.id, "DECLINED")} submit="Decline" variant="secondary" quiet />
              </>
            )}
            {order.returnStatus === "APPROVED" && (
              <ActionForm action={answerReturnAction.bind(null, store.slug, order.id, "RETURNED")} submit="Parcel is back" quiet
                confirm="Is the parcel back with you? The items go back into stock and the order is closed." />
            )}
          </div>
        </Card>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <Card title="Items" flush>
          <ul className="divide-y divide-stone-100">
            {order.items.map((i) => (
              <li key={i.id} className="flex justify-between gap-4 px-5 py-4 text-sm">
                <span>
                  <span className="block font-medium">{i.title}</span>
                  <span className="text-stone-500">{[i.variantLabel, `${i.quantity} × ${formatPaise(i.unitPricePaise)}`].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="font-medium tabular-nums">{formatPaise(i.unitPricePaise * i.quantity)}</span>
              </li>
            ))}
          </ul>
          <dl className="space-y-1.5 border-t border-stone-200 bg-stone-50 px-5 py-4 text-sm">
            <div className="flex justify-between"><dt className="text-stone-500">Items</dt><dd className="tabular-nums">{formatPaise(order.subtotalPaise)}</dd></div>
            {order.discountPaise > 0 && <div className="flex justify-between text-emerald-700"><dt>Discount</dt><dd className="tabular-nums">-{formatPaise(order.discountPaise)}</dd></div>}
            <div className="flex justify-between"><dt className="text-stone-500">Delivery</dt><dd className="tabular-nums">{formatPaise(order.shippingPaise)}</dd></div>
            <div className="flex justify-between text-base font-semibold"><dt>{!order.totalPaise ? "Nothing to pay" : upi ? (order.paidAt ? "Paid by UPI" : "To be paid by UPI") : online ? (order.paidAt ? "Paid online" : "To be paid online") : "Collect in cash"}</dt><dd className="tabular-nums">{formatPaise(order.totalPaise)}</dd></div>
          </dl>
        </Card>
        <Card title="Deliver to">
          <address className="space-y-1 text-sm not-italic text-stone-600">
            <p className="font-semibold text-stone-900">{to.name}</p>
            <p>{to.address}</p>
            <p>{to.city}, {to.state} {to.pincode}</p>
            <p className="pt-2"><a href={`tel:${to.phone}`} className="font-semibold text-brand-700 hover:underline">{to.phone}</a></p>
          </address>
        </Card>
        {reached >= 1 && (
          <Card title="Courier" description="Shown to the customer on their order page." className="print:hidden">
            <ActionForm action={setTrackingAction.bind(null, store.slug, order.id)} submit="Save" variant="secondary" className="space-y-4">
              <Field label="Courier name" name="courier" maxLength={60} placeholder="DTDC" defaultValue={order.courier} />
              <Field label="Tracking number" name="trackingCode" maxLength={60} defaultValue={order.trackingCode} />
            </ActionForm>
          </Card>
        )}
      </div>
    </>
  );
}
