import { canCancelOwn, formatPaise, parseProfile, whatsappUrl, type getOrder } from "@fashionos/core";
import { CheckIcon } from "@fashionos/ui";
import Link from "next/link";
import { PayByUpi } from "./pay-by-upi";
import { PostForm } from "./post-form";
import { PrintBill } from "./print-bill";
import { ReviewForms } from "./review-form";
import { Totals } from "./totals";

type Order = NonNullable<Awaited<ReturnType<typeof getOrder>>>;

const steps = [["CONFIRMED", "Ordered"], ["PACKED", "Packed"], ["SHIPPED", "On the way"], ["DELIVERED", "Delivered"]] as const;
const returns: Record<string, string> = { REQUESTED: "Return requested", APPROVED: "Return accepted", RETURNED: "Returned" };

/** One or two words for where an order is. */
export function orderState({ status, returnStatus }: { status: string; returnStatus: string }) {
  if (status === "PENDING_PAYMENT") return "Waiting for payment";
  return returns[returnStatus] ?? steps.find(([s]) => s === status)?.[1] ?? "Cancelled";
}

/** An order as its shopper sees it, with everything they can still do to it. */
export function OrderView({ order, store, back, kept = false, signedIn, mayCancel = false, toReview }: {
  order: Order; store: { name: string; profile: unknown; payment: unknown }; back: string; kept?: boolean; signedIn: boolean;
  /** Only on the page in their own account. */
  mayCancel?: boolean;
  toReview: { productId: string; title: string }[];
}) {
  const upi = order.paymentMethod === "UPI";
  const online = order.paymentMethod === "RAZORPAY";
  const unpaid = order.status === "PENDING_PAYMENT";
  const reached = unpaid ? 0 : steps.findIndex(([status]) => status === order.status);
  const cancelled = order.status === "CANCELLED";
  const { whatsapp, returns: policy, address, phone } = parseProfile(store.profile);
  const to = order.shippingAddress as Record<string, string>;
  const heading = order.returnStatus === "RETURNED" ? "was returned" : cancelled ? "was cancelled" : reached === 0 ? "placed" : steps[reached]?.[1].toLowerCase();
  const note = {
    REQUESTED: "You asked to return this order. The shop will answer soon.",
    APPROVED: "The shop accepted your return. They will tell you how to send it back.",
    DECLINED: "The shop could not accept this return. Message them if you have questions.",
    RETURNED: "The shop has received your return.",
  }[order.returnStatus];

  return (
    <section className="mx-auto max-w-xl text-center">
      {!cancelled && (
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[var(--shop-primary)] text-white"><CheckIcon className="h-8 w-8" /></span>
      )}
      {/* The top of the printed bill. */}
      <div className="hidden text-left text-sm print:block">
        <p className="text-xl font-bold">{store.name}</p>
        {address && <p>{address}</p>}
        {phone && <p>{phone}</p>}
        <p className="mt-2">{order.createdAt.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "long" })} · {!order.totalPaise ? "Nothing to pay" : upi ? (order.paidAt ? "Paid by UPI" : "To be paid by UPI") : online ? (order.paidAt ? "Paid online" : "To be paid online") : "Cash on delivery"}</p>
      </div>
      <h1 className="shop-heading mt-6 text-3xl font-semibold">Order #{order.number} {heading}</h1>
      {!cancelled && !upi && !online && order.totalPaise > 0 && order.status !== "DELIVERED" && <p className="mt-3 opacity-80">Pay {formatPaise(order.totalPaise)} in cash when it arrives.</p>}
      {unpaid && upi && !order.paymentRef && <p className="mt-3 opacity-80">Pay by UPI so the shop can pack it.</p>}
      {!cancelled && order.paidAt && <p className="mt-3 opacity-80">Your payment of {formatPaise(order.totalPaise)} has arrived.</p>}
      {cancelled && online && (
        <p className="mt-3 opacity-80">
          {order.refundRef ? `${formatPaise(order.refundPaise)} is on its way back to you. Banks take 5 to 7 working days.`
            : order.paidAt ? "The shop will send your money back the way you paid. Contact them if you have questions."
            : "It was not paid in time, or it was cancelled before payment. If money left your account, it comes back by itself or through the shop."}
        </p>
      )}
      {cancelled && upi && (order.paidAt || order.paymentRef) && <p className="mt-3 opacity-80">If you have paid, contact the shop about your money.</p>}
      {kept && (
        <p role="status" className="mt-4 rounded-lg bg-amber-100 px-4 py-3 text-sm font-medium text-amber-900">
          This order was already placed with the delivery details you sent first. To change them, contact the shop.
        </p>
      )}
      {note && <p role="status" className="mt-4 rounded-lg bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">{note}</p>}
      {unpaid && online && (
        <div className="print:hidden shop-panel mt-6 text-sm text-stone-900">
          <p className="font-semibold">This order is waiting for your payment.</p>
          {/* A full page load: only that page may open the payment window. */}
          <a href={`/order/online?order=${order.id}`} className="shop-button mt-4 w-full">Pay {formatPaise(order.totalPaise)}</a>
          <p className="mt-3 text-stone-600">Paid just now? Your bank may need a minute. <a href={back} className="font-semibold underline underline-offset-4">Check again</a></p>
        </div>
      )}
      {unpaid && upi && <PayByUpi order={order} store={store} back={back} />}
      {!cancelled && (
        <ol aria-label="Progress" className="print:hidden mt-8 grid grid-cols-4 gap-2 text-xs font-medium sm:text-sm">
          {steps.map(([status, label], i) => (
            <li key={status} aria-current={i === reached ? "step" : undefined}
              className={`border-t-4 pt-2 ${i <= reached ? "border-[var(--shop-primary)]" : "border-current/15 opacity-75"}`}>{label}</li>
          ))}
        </ol>
      )}
      {(order.courier || order.trackingCode) && !cancelled && (
        <p className="shop-panel mt-6 !py-4 text-sm text-stone-900">Sent with <strong>{order.courier || "courier"}</strong>{order.trackingCode && <>, tracking number <strong className="select-all break-words font-mono">{order.trackingCode}</strong></>}</p>
      )}
      <div className="shop-panel mt-6 text-left text-stone-900">
        <ul className="mb-4 divide-y divide-stone-200 border-b border-stone-200 text-sm">
          {order.items.map((item) => (
            <li key={item.id} className="flex justify-between gap-3 py-3">
              <span className="min-w-0 break-words">{item.title} {item.variantLabel && `(${item.variantLabel})`} × {item.quantity}</span>
              <span className="tabular-nums">{formatPaise(item.unitPricePaise * item.quantity)}</span>
            </li>
          ))}
        </ul>
        <Totals {...order} />
        <address className="mt-4 break-words border-t border-stone-200 pt-4 text-sm not-italic leading-relaxed text-stone-600">
          <strong className="block text-stone-900">Deliver to</strong>{to.name}, {to.address}, {to.city}, {to.state} {to.pincode}
        </address>
      </div>
      {!cancelled && <PrintBill />}
      {!signedIn && !cancelled && (
        <p className="print:hidden shop-panel mt-4 !py-4 text-sm text-stone-900">
          Keep the order number to track it, or <Link href="/account?new=1" className="font-semibold text-[var(--shop-primary)] underline">create an account</Link> to keep this order there.
        </p>
      )}
      <div className="mt-8 flex flex-wrap justify-center gap-3 print:hidden">
        <form action="/order/again" method="post"><input type="hidden" name="orderId" value={order.id} /><button className="shop-button">Order again</button></form>
        {whatsapp && <a href={whatsappUrl(whatsapp, `Hello, this is about my order #${order.number}.`)} target="_blank" rel="noreferrer" className="shop-button !bg-emerald-700">Message the shop</a>}
        {mayCancel && canCancelOwn(order) && (
          <PostForm plain action="/order/cancel" submit="Cancel order" className="grid gap-3" hidden={{ orderId: order.id, back }} confirm="Cancel this order? This cannot be undone." />
        )}
      </div>
      <ReviewForms orderId={order.id} products={toReview} />
      {order.status === "DELIVERED" && !order.returnStatus && policy && (
        <details className="print:hidden shop-panel mt-6 text-left text-stone-900">
          <summary className="cursor-pointer font-semibold">Return or exchange</summary>
          <p className="mt-3 whitespace-pre-line text-sm text-stone-600">{policy}</p>
          <PostForm action="/order/return" submit="Ask the shop" className="mt-4 grid gap-4" hidden={{ orderId: order.id, back }}
            fields={[{ name: "reason", label: "What is wrong, and what would you like?", rows: 3, maxLength: 500 }]} />
        </details>
      )}
      <Link href="/shop" className="print:hidden mt-6 inline-block py-2 text-sm font-semibold underline underline-offset-4">Continue shopping</Link>
    </section>
  );
}
