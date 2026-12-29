"use client";

import { addressSchema, fieldErrors } from "@fashionos/core/validation";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";

type Errors = Record<string, string>;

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

export function CheckoutForm({ checkoutKey, total, label }: { checkoutKey: string; total: number; label: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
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

    setErrors({});
    setBusy(true);
    const response = await fetch("/checkout/place", { method: "POST", body: data }).catch(() => null);
    // A full page load, so the cart count and confirmation are fresh.
    if (response?.ok) return window.location.assign("/order/placed");
    const body = await response?.json().catch(() => null);
    setBusy(false);
    if (body?.fields) return showErrors(form, body.fields);
    setError(body?.error ?? "Could not place the order. Check your connection and try again.");
    router.refresh(); // show current prices and stock
  }

  return (
    // method="post" keeps the address out of the URL even before the script loads.
    <form method="post" action="/checkout/place" onSubmit={submit} onChange={change} noValidate className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="checkoutKey" value={checkoutKey} />
      <input type="hidden" name="expectedTotal" value={total} />
      <Input errors={errors} label="Full name" name="name" autoComplete="name" maxLength={80} />
      <Input errors={errors} label="Mobile number" name="phone" type="tel" inputMode="numeric" autoComplete="tel" maxLength={16} />
      <Input errors={errors} wide label="House, street and area" name="address" autoComplete="street-address" maxLength={300} />
      <Input errors={errors} label="City or town" name="city" autoComplete="address-level2" maxLength={80} />
      <Input errors={errors} label="State" name="state" autoComplete="address-level1" defaultValue="Tamil Nadu" maxLength={60} />
      <Input errors={errors} label="Pincode" name="pincode" inputMode="numeric" autoComplete="postal-code" maxLength={6} />
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2">{error}</p>}
      <button type="submit" disabled={busy || !ready} className="shop-button w-full sm:col-span-2">
        {busy ? "Placing order…" : `Place order, pay ${label} on delivery`}
      </button>
    </form>
  );
}
