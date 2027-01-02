"use client";

import { MAX_PLACES, type PaymentSettings, type Shipping } from "@fashionos/core/checkout-rules";
import { Button, Card, Field, Select } from "@fashionos/ui";
import Link from "next/link";
import { useState, useTransition } from "react";
import { setShippingAction } from "@/app/order-actions";
import { states } from "@/lib/states";

interface Place { key: number; name: string; areas: string; flat: string }

const rupees = (paise: number | null) => (paise === null ? "" : String(paise / 100));

/** What each place costs, then the few things that hold for every order. Saved together. */
export function DeliveryEditor({ storeSlug, shipping, payment }: { storeSlug: string; shipping: Shipping; /** Only for the owner, who decides on cash. */ payment: PaymentSettings | null }) {
  const [cod, setCod] = useState(payment?.cod ?? true);
  const [places, setPlaces] = useState<Place[]>(() => shipping.places.map((p, key) => ({ key, name: p.name, areas: p.areas.join(", "), flat: rupees(p.flatPaise) })));
  const [nextKey, setNextKey] = useState(shipping.places.length);
  const [elsewhere, setElsewhere] = useState(shipping.elsewhere);
  const [shop, setShop] = useState({
    flat: rupees(shipping.flatPaise), freeAbove: rupees(shipping.freeAbovePaise), minDays: String(shipping.minDays ?? ""), maxDays: String(shipping.maxDays ?? ""),
  });
  const [message, setMessage] = useState<{ error?: string; saved?: boolean }>({});
  const [busy, start] = useTransition();

  const edit = (key: number, change: Partial<Place>) => { setMessage({}); setPlaces((all) => all.map((p) => (p.key === key ? { ...p, ...change } : p))); };
  const editShop = (change: Partial<typeof shop>) => { setMessage({}); setShop((now) => ({ ...now, ...change })); };
  function add(name: string) {
    setMessage({});
    setPlaces((all) => [...all, { key: nextKey, name, areas: states[name] ?? "", flat: "" }]);
    setNextKey(nextKey + 1);
  }
  // With no places listed there is only "everywhere".
  const everywhere = elsewhere || !places.length;
  const save = () => start(async () => {
    try {
      const result = await setShippingAction(storeSlug, { ...shop, ...(payment && { cod }), elsewhere: everywhere, places: places.map(({ key: _, ...p }) => p) });
      setMessage(result.error ? { error: result.error } : { saved: true });
    } catch {
      setMessage({ error: "Something went wrong. Check your connection and try again." });
    }
  });

  return (
    <div className="max-w-3xl space-y-6">
      <Card title="Delivery charge" description="Enter 0 for free delivery. Add a place only if its charge is different.">
        {places.length > 0 && (
          <ul className="mb-5 space-y-5 border-b border-stone-200 pb-5">
            {places.map((place) => (
              <li key={place.key} className="grid grid-cols-[1fr_auto] items-end gap-3 sm:grid-cols-[1fr_1.4fr_7rem_auto]">
                <div className="max-sm:col-span-2"><Field label="Place" maxLength={40} placeholder="Coimbatore" value={place.name} onChange={(e) => edit(place.key, { name: e.target.value })} /></div>
                <div className="max-sm:col-span-2"><Field label="Pincodes, or how they start" maxLength={1500} placeholder="641, 642001" value={place.areas} onChange={(e) => edit(place.key, { areas: e.target.value })} /></div>
                <Field label="Charge (₹)" inputMode="decimal" maxLength={10} placeholder="0" value={place.flat} onChange={(e) => edit(place.key, { flat: e.target.value })} />
                <Button type="button" variant="ghost" aria-label={`Remove ${place.name || "this place"}`} onClick={() => { setMessage({}); setPlaces((all) => all.filter((p) => p.key !== place.key)); }}>Remove</Button>
              </li>
            ))}
          </ul>
        )}
        {places.length > 0 && (
          <label className="mb-3 flex items-center gap-2 text-sm font-medium text-stone-700">
            <input type="checkbox" checked={elsewhere} onChange={(e) => { setMessage({}); setElsewhere(e.target.checked); }} className="h-4 w-4 accent-brand-600" />
            Deliver to all other places too
          </label>
        )}
        {everywhere && <div className="max-w-48"><Field label={places.length ? "Charge for other places (₹)" : "Charge (₹)"} inputMode="decimal" maxLength={10} placeholder="0" value={shop.flat} onChange={(e) => editShop({ flat: e.target.value })} /></div>}
        {places.length < MAX_PLACES && (
          <div className="mt-5 flex flex-wrap items-end gap-3">
            <Button type="button" variant="secondary" onClick={() => add("")}>+ Add a place</Button>
            <Select label="Or a whole state" value="" onChange={(e) => e.target.value && add(e.target.value)}>
              <option value="">Choose a state</option>
              {Object.keys(states).map((name) => <option key={name}>{name}</option>)}
            </Select>
          </div>
        )}
      </Card>

      <Card title="For every order" description="Leave empty what you do not want to promise.">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Free delivery from (₹)" inputMode="decimal" maxLength={10} value={shop.freeAbove} onChange={(e) => editShop({ freeAbove: e.target.value })} />
          <Field label="Arrives in, minimum days" inputMode="numeric" maxLength={2} placeholder="3" value={shop.minDays} onChange={(e) => editShop({ minDays: e.target.value })} />
          <Field label="Maximum days" inputMode="numeric" maxLength={2} placeholder="7" value={shop.maxDays} onChange={(e) => editShop({ maxDays: e.target.value })} />
        </div>
      </Card>

      {payment && (
        <Card title="Cash on delivery">
          <label className={`flex items-start gap-3 text-sm ${payment.razorpay ? "cursor-pointer" : ""}`}>
            <input type="checkbox" checked={cod} disabled={!payment.razorpay} onChange={(e) => { setMessage({}); setCod(e.target.checked); }} className="mt-0.5 h-4 w-4 flex-none accent-brand-600" />
            <span>
              <span className="block font-medium text-stone-900">Take cash when the order is delivered</span>
              <span className="text-stone-500">{payment.razorpay ? "Untick it if you want to be paid before you send anything." : <>On until you <Link href={`/${storeSlug}/payment`} className="font-semibold text-brand-700 hover:underline">connect online payment</Link>, so people can always order.</>}</span>
            </span>
          </label>
        </Card>
      )}

      {message.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{message.error}</p>}
      {message.saved && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-900">Saved. Your shop uses this now.</p>}
      <Button type="button" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save delivery"}</Button>
    </div>
  );
}
