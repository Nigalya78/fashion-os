"use client";

import { deliveryDays, quoteDelivery, type PaymentChoice, type Shipping } from "@fashionos/core/checkout-rules";
import { formatPaise } from "@fashionos/core/money";
import { addressSchema, fieldErrors } from "@fashionos/core/validation";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { Totals } from "./totals";

type Errors = Record<string, string>;

interface Delivery { pincode: string; setPincode: (value: string) => void; quote: ReturnType<typeof quoteDelivery>; days: string; subtotalPaise: number; discountPaise: number; totalPaise: number }
const DeliveryContext = createContext<Delivery | null>(null);
const useDelivery = () => useContext(DeliveryContext)!;

/** Shares the pincode being typed between the form and the summary, so the charge is right before ordering. The server works it out again. */
export function CheckoutDelivery({ shipping, subtotalPaise, discountPaise, pincode: first = "", children }: {
  shipping: Shipping; subtotalPaise: number; discountPaise: number; pincode?: string; children: ReactNode;
}) {
  const [pincode, setPincode] = useState(first);
  const quote = quoteDelivery(shipping, pincode.trim(), subtotalPaise);
  const totalPaise = subtotalPaise - discountPaise + (quote.paise ?? 0);
  return <DeliveryContext value={{ days: deliveryDays(shipping), pincode, setPincode, quote, subtotalPaise, discountPaise, totalPaise }}>{children}</DeliveryContext>;
}

export function CheckoutTotals() {
  const { quote, days, subtotalPaise, discountPaise, totalPaise } = useDelivery();
  return (
    <div aria-live="polite">
      <Totals subtotalPaise={subtotalPaise} discountPaise={discountPaise} shippingPaise={quote.paise} totalPaise={totalPaise} unknown={quote.refused ? "Not available" : "Enter your pincode"} />
      {days && !quote.refused && <p className="mt-3 text-sm">Arrives in {days}</p>}
    </div>
  );
}

const payWords: Record<PaymentChoice, { title: string; text: string }> = {
  COD: { title: "Cash on delivery", text: "Pay in cash when your order arrives." },
  RAZORPAY: { title: "Pay online", text: "UPI, card or net banking. Your order is confirmed at once." },
  UPI: { title: "Pay to the shop's UPI ID", text: "Any UPI app. The shop's UPI ID is shown after you order, and it packs your order once the payment arrives." },
};

const noDelivery = "This shop does not deliver to that pincode";

function Input({ label, name, errors, wide, ...props }:
  React.ComponentProps<"input"> & { label: string; name: string; errors: Errors; wide?: boolean }) {
  const error = errors[name];
  return (
    <label className={`block text-sm font-medium ${wide ? "sm:col-span-2" : ""}`}>
      {label}
      <input className={`shop-input ${error ? "!border-red-600" : ""}`} name={name} required
        aria-invalid={!!error} aria-describedby={error ? `${name}-error` : undefined} {...props} />
      {error && <span id={`${name}-error`} className="mt-1 block font-normal text-red-700">{error}</span>}
    </label>
  );
}

export function CheckoutForm({ checkoutKey, items, coupon, payments, saved, signedIn, askEmail }: {
  checkoutKey: string; items: string; coupon: string; payments: PaymentChoice[]; saved: Record<string, string>; signedIn: boolean; askEmail: boolean;
}) {
  const router = useRouter();
  const { pincode, setPincode, quote, totalPaise } = useDelivery();
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [chosen, setChosen] = useState(payments[0]!);
  // The shop can change what it takes while this page is open.
  const payment = payments.includes(chosen) ? chosen : payments[0]!;
  // Kept across refreshes: if the reply is lost, trying again must not order twice.
  const [key] = useState(checkoutKey);
  useEffect(() => setReady(true), []);

  function showErrors(form: HTMLFormElement, found: Errors) {
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) form.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
  }

  // Clears a field's message as soon as the shopper edits it.
  function change(event: ChangeEvent<HTMLFormElement>) {
    const { name } = event.target as unknown as HTMLInputElement;
    if (errors[name]) setErrors(({ [name]: _, ...rest }) => rest);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setError("");
    // The same rules the server applies, so most mistakes never leave the phone.
    const checked = addressSchema.safeParse(Object.fromEntries(data));
    if (!checked.success) return showErrors(form, fieldErrors(checked.error));
    if (quote.refused) return showErrors(form, { pincode: noDelivery });

    setErrors({});
    setBusy(true);
    const response = await fetch("/checkout/place", { method: "POST", body: data }).catch(() => null);
    // A full page load, so the cart count and confirmation are fresh.
    const body = await response?.json().catch(() => null);
    if (response?.ok) return window.location.assign(body?.pay ? "/order/online" : body?.kept ? "/order/placed?kept=1" : "/order/placed");
    setBusy(false);
    if (body?.fields) {
      // The shop may have changed where it delivers since this page was opened.
      router.refresh();
      return showErrors(form, body.fields);
    }
    setError(body?.error ?? "Could not place the order. Check your connection and try again.");
    // Without a whole answer we may be offline, where a refresh would reload the page and lose the address.
    if (body) router.refresh(); // show current prices and stock
  }

  return (
    // method="post" keeps the address out of the URL even before the script loads.
    <form method="post" action="/checkout/place" onSubmit={submit} onChange={change} noValidate className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="checkoutKey" value={key} />
      <input type="hidden" name="items" value={items} />
      <input type="hidden" name="expectedTotal" value={totalPaise} />
      <input type="hidden" name="coupon" value={coupon} />
      <Input errors={errors} label="Full name" name="name" defaultValue={saved.name} autoComplete="name" maxLength={80} />
      <Input errors={errors} label="Mobile number" name="phone" defaultValue={saved.phone} type="tel" inputMode="numeric" autoComplete="tel" maxLength={16} />
      <Input errors={errors} wide label="House, street and area" name="address" defaultValue={saved.address} autoComplete="street-address" maxLength={300} />
      <Input errors={errors} label="City or town" name="city" defaultValue={saved.city} autoComplete="address-level2" maxLength={80} />
      <Input errors={errors} label="State" name="state" autoComplete="address-level1" defaultValue={saved.state ?? "Tamil Nadu"} maxLength={60} />
      <Input errors={quote.refused ? { pincode: noDelivery, ...errors } : errors} label="Pincode" name="pincode" value={pincode} onChange={(e) => setPincode(e.target.value)} inputMode="numeric" autoComplete="postal-code" maxLength={6} />
      {askEmail && <Input errors={errors} wide label="Email for order updates (optional)" name="email" type="email" required={false} defaultValue={saved.email} autoComplete="email" maxLength={254} />}
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="remember" defaultChecked className="h-4 w-4 accent-[var(--shop-primary)]" />
        {signedIn ? "Save this address to my account" : "Remember my details on this device for next time"}
      </label>
      <fieldset className="mt-2 grid min-w-0 gap-2 sm:col-span-2">
        <legend className="mb-2 font-semibold">Payment</legend>
        {payments.map((method) => (
          <label key={method} className={`flex gap-3 rounded-lg border p-3 text-sm ${payment === method ? "border-[var(--shop-primary)] bg-[var(--shop-primary)]/5" : "border-stone-300"}`}>
            <input type="radio" name="payment" value={method} checked={payment === method} onChange={() => setChosen(method)} className="mt-0.5 h-4 w-4 flex-none accent-[var(--shop-primary)]" />
            <span><span className="block font-semibold">{payWords[method].title}</span><span className="block text-stone-600">{payWords[method].text}</span></span>
          </label>
        ))}
      </fieldset>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2">{error}</p>}
      <button type="submit" disabled={busy || !ready} className="shop-button w-full sm:col-span-2">
        {busy ? "Placing order…" : quote.paise === null ? "Place order" : `Place order, pay ${formatPaise(totalPaise)} ${payment === "UPI" ? "by UPI" : payment === "RAZORPAY" ? "online" : "on delivery"}`}
      </button>
    </form>
  );
}
