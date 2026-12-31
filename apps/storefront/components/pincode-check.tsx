"use client";

import { deliversTo, deliveryDays, type Shipping } from "@fashionos/core/checkout-rules";
import { useState, type FormEvent } from "react";

/** Answers from the shop's own delivery settings, so nothing is sent anywhere. */
export function PincodeCheck({ shipping, terms }: { shipping: Shipping; terms: string }) {
  const [answer, setAnswer] = useState<{ good: boolean; text: string } | null>(null);
  function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const pincode = String(new FormData(event.currentTarget).get("pincode") ?? "").trim();
    if (!/^[1-9]\d{5}$/.test(pincode)) return setAnswer({ good: false, text: "Enter a 6-digit pincode" });
    if (!deliversTo(shipping, pincode)) return setAnswer({ good: false, text: `Sorry, no delivery to ${pincode} yet.` });
    const days = deliveryDays(shipping);
    setAnswer({ good: true, text: `Yes, delivered to ${pincode}${days && ` in ${days}`}. ${terms}.` });
  }
  return (
    <form onSubmit={check} noValidate className="mt-6">
      <label htmlFor="pincode-check" className="text-sm font-semibold">Check delivery to your pincode</label>
      <div className="mt-2 flex max-w-sm gap-2">
        <input id="pincode-check" name="pincode" inputMode="numeric" maxLength={6} autoComplete="postal-code" placeholder="625001" onChange={() => setAnswer(null)} className="shop-input !mt-0 !py-2" />
        <button className="shop-button flex-none !px-5 !py-2">Check</button>
      </div>
      <p role="status" className={answer ? `mt-2 text-sm font-medium ${answer.good ? "text-emerald-700" : "text-red-700"}` : "sr-only"}>{answer?.text}</p>
    </form>
  );
}
