import { formatPaise, parsePayment, upiLink } from "@fashionos/core";
import { QrCode } from "@fashionos/ui/qr-code";
import { CopyText } from "./copy-text";
import { PostForm } from "./post-form";

/** How to pay an order that waits for its UPI payment, and where to say it is paid. */
export function PayByUpi({ order, store, back }: {
  order: { id: string; number: number; totalPaise: number; paymentRef: string }; store: { name: string; payment: unknown }; back: string;
}) {
  const settings = parsePayment(store.payment);
  const amount = formatPaise(order.totalPaise);
  const link = settings.upiId && upiLink(settings, store.name, order.totalPaise, order.number);
  const form = (
    <PostForm action="/order/pay" submit={order.paymentRef ? "Change number" : "I have paid"} className="grid gap-3 text-left" hidden={{ orderId: order.id, back }}
      fields={[{ name: "paymentRef", label: "UPI reference number", hint: "Your payment app shows it after you pay. Usually 12 digits.", value: order.paymentRef, maxLength: 40, autoComplete: "off" }]} />
  );
  if (order.paymentRef) {
    return (
      <div className="print:hidden shop-panel mt-6 text-sm text-stone-900">
        <p role="status" className="font-semibold">Thank you. The shop is checking your payment of {amount}.</p>
        <p className="mt-1 text-stone-600">Reference {order.paymentRef}. Your order is packed once the shop has seen it.</p>
        <details className="mt-3"><summary className="cursor-pointer py-1 font-semibold">Wrong number?</summary><div className="mt-3">{form}</div></details>
      </div>
    );
  }
  return (
    <div className="print:hidden shop-panel mt-6 grid gap-5 text-sm text-stone-900">
      {link ? (
        <div>
          <h2 className="text-base font-semibold">1. Pay {amount}</h2>
          {/* A phone opens its own app; any other screen shows a code for the phone to scan. */}
          <a href={link} className="shop-button mt-4 w-full md:!hidden">Open my UPI app</a>
          <div className="max-md:hidden">
            <QrCode value={link} label={`QR code to pay ${amount}`} className="mx-auto mt-3 h-52 w-52" />
            <p className="text-stone-600">Scan with any UPI app</p>
          </div>
          <div className="mt-4"><span className="text-stone-600">Or pay to this UPI ID</span><CopyText text={settings.upiId} label="Copy the UPI ID" /></div>
          {settings.upiName && <p className="text-stone-600">Your app should show the name {settings.upiName}</p>}
        </div>
      ) : <p>Contact the shop to ask how to pay {amount}.</p>}
      <div className="border-t border-stone-200 pt-5">
        <h2 className="mb-3 text-base font-semibold">2. Tell the shop you have paid</h2>
        {form}
      </div>
    </div>
  );
}
