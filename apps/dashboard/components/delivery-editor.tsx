"use client";

import { isPincode, MAX_PLACES, rateFor, rateText, deliveryDays, type Rate, type Shipping } from "@fashionos/core/checkout-rules";
import { Button, Card, Field, Select, TextArea } from "@fashionos/ui";
import { useState, useTransition } from "react";
import { setShippingAction } from "@/app/order-actions";
import { states } from "@/lib/states";

interface RateText { flat: string; freeAbove: string; minDays: string; maxDays: string }
interface PlaceText extends RateText { key: number; name: string; areas: string }

const show = (value: number | null) => (value === null ? "" : String(value));
const typed = (rate: Rate): RateText => ({ flat: String(rate.flatPaise / 100), freeAbove: rate.freeAbovePaise === null ? "" : String(rate.freeAbovePaise / 100), minDays: show(rate.minDays), maxDays: show(rate.maxDays) });
const blank: RateText = { flat: "", freeAbove: "", minDays: "", maxDays: "" };

function RateFields({ value, onChange }: { value: RateText; onChange: (change: Partial<RateText>) => void }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Delivery charge (₹)" inputMode="decimal" maxLength={10} value={value.flat} onChange={(e) => onChange({ flat: e.target.value })} placeholder="0" hint="0 is free." />
      <Field label="Free from an order of (₹)" inputMode="decimal" maxLength={10} value={value.freeAbove} onChange={(e) => onChange({ freeAbove: e.target.value })} hint="Blank to always charge." />
      <Field label="Arrives in, at least (working days)" inputMode="numeric" maxLength={2} value={value.minDays} onChange={(e) => onChange({ minDays: e.target.value })} hint="Blank to say nothing." />
      <Field label="At most (working days)" inputMode="numeric" maxLength={2} value={value.maxDays} onChange={(e) => onChange({ maxDays: e.target.value })} />
    </div>
  );
}

/** Each place with its own charge, then what applies everywhere else. Saved together. */
export function DeliveryEditor({ storeSlug, shipping }: { storeSlug: string; shipping: Shipping }) {
  const [places, setPlaces] = useState<PlaceText[]>(() => shipping.places.map((p, key) => ({ key, name: p.name, areas: p.areas.join(", "), ...typed(p) })));
  const [elsewhere, setElsewhere] = useState(shipping.elsewhere);
  const [rest, setRest] = useState(() => (shipping.elsewhere ? typed(shipping) : blank));
  const [nextKey, setNextKey] = useState(shipping.places.length);
  const [message, setMessage] = useState<{ error?: string; saved?: boolean }>({});
  const [busy, start] = useTransition();
  const [changed, setChanged] = useState(false);

  const touch = () => { setMessage({}); setChanged(true); };
  const edit = (key: number, change: Partial<PlaceText>) => { touch(); setPlaces((all) => all.map((p) => (p.key === key ? { ...p, ...change } : p))); };
  function add(name: string) {
    touch();
    setPlaces((all) => [...all, { key: nextKey, name, areas: states[name] ?? "", ...blank }]);
    setNextKey(nextKey + 1);
  }
  const save = () => start(async () => {
    try {
      const result = await setShippingAction(storeSlug, { ...rest, elsewhere, places: places.map(({ key: _, ...p }) => p) });
      setMessage(result.error ? { error: result.error } : { saved: true });
      if (!result.error) setChanged(false);
    } catch {
      setMessage({ error: "Something went wrong. Check your connection and try again." });
    }
  });

  return (
    <div className="max-w-2xl space-y-6">
      <Card title="Places with their own charge" description="For example, free in your own city and ₹60 in the rest of the state. Skip this if you charge the same everywhere.">
        <ul className="space-y-4">
          {places.map((place) => (
            <li key={place.key} className="space-y-4 rounded-lg border border-stone-200 p-4">
              <div className="flex items-end gap-3">
                <div className="min-w-0 flex-1"><Field label="Place" maxLength={40} placeholder="Coimbatore" value={place.name} onChange={(e) => edit(place.key, { name: e.target.value })} /></div>
                <Button type="button" variant="ghost" aria-label={`Remove ${place.name || "this place"}`} onClick={() => { touch(); setPlaces((all) => all.filter((p) => p.key !== place.key)); }}>Remove</Button>
              </div>
              <TextArea label="Pincodes" rows={2} maxLength={1500} placeholder="641, 642001" value={place.areas} onChange={(e) => edit(place.key, { areas: e.target.value })}
                hint="The first digits are enough: 641 covers 641001 to 641999." />
              <RateFields value={place} onChange={(change) => edit(place.key, change)} />
            </li>
          ))}
        </ul>
        {places.length < MAX_PLACES && (
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <Button type="button" variant="secondary" onClick={() => add("")}>+ Add a city or area</Button>
            <Select label="Or add a whole state" value="" onChange={(e) => e.target.value && add(e.target.value)}>
              <option value="">Choose a state</option>
              {Object.keys(states).map((name) => <option key={name}>{name}</option>)}
            </Select>
          </div>
        )}
        {places.length > 1 && <p className="mt-4 text-sm text-stone-500">When two places cover a pincode, the closer one is used: 641 comes before 64.</p>}
      </Card>

      <Card title={places.length ? "Everywhere else" : "Everywhere"}>
        <label className="mb-4 flex items-center gap-2 text-sm font-medium text-stone-700">
          <input type="checkbox" checked={elsewhere} onChange={(e) => { touch(); setElsewhere(e.target.checked); }} className="h-4 w-4 accent-brand-600" />
          {places.length ? "I also deliver outside the places above" : "I deliver everywhere in India"}
        </label>
        {elsewhere ? <RateFields value={rest} onChange={(change) => { touch(); setRest({ ...rest, ...change }); }} />
          : <p className="text-sm text-stone-500">Shoppers outside your places are told you do not deliver there yet.</p>}
      </Card>

      {message.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{message.error}</p>}
      {message.saved && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-900">Saved. Your shop uses these charges now.</p>}
      <Button type="button" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save delivery charges"}</Button>

      {!changed && <TryPincode shipping={shipping} />}
    </div>
  );
}

/** So a seller can see what a shopper would pay, from what is saved. */
function TryPincode({ shipping }: { shipping: Shipping }) {
  const [pincode, setPincode] = useState("");
  const rate = isPincode(pincode) ? rateFor(shipping, pincode) : undefined;
  const days = rate && deliveryDays(rate);
  return (
    <Card title="Try a pincode" description="See what a shopper there would pay.">
      <Field label="Pincode" inputMode="numeric" maxLength={6} value={pincode} onChange={(e) => setPincode(e.target.value.trim())} placeholder="641001" />
      <p role="status" className="mt-3 text-sm font-medium">
        {rate === undefined ? "" : rate === null ? "You do not deliver there." : `Delivery: ${rateText(rate)}${days ? `. Arrives in ${days}` : ""}.`}
      </p>
    </Card>
  );
}
