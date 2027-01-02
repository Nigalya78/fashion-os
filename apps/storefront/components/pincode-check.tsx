"use client";

import { deliveryDays, isPincode, rateFor, rateText, type Shipping } from "@fashionos/core/checkout-rules";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

/** Answers from the shop's own delivery settings, and remembers the pincode so the cart can show the right charge. */
export function PincodeCheck({ shipping, pincode = "", inCart = false }: { shipping: Shipping; pincode?: string; inCart?: boolean }) {
  const router = useRouter();
  const [answer, setAnswer] = useState<{ good: boolean; text: string } | null>(null);
  function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const typed = String(new FormData(event.currentTarget).get("pincode") ?? "").trim();
    if (!isPincode(typed)) return setAnswer({ good: false, text: "Enter a 6-digit pincode" });
    document.cookie = `pincode=${typed}; path=/; max-age=${60 * 60 * 24 * 180}; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    const rate = rateFor(shipping, typed);
    const days = rate && deliveryDays(rate);
    setAnswer(rate ? { good: true, text: `Yes, delivered to ${typed}${days && ` in ${days}`}. Delivery: ${rateText(rate)}.` } : { good: false, text: `Sorry, no delivery to ${typed} yet.` });
    if (inCart) router.refresh(); // the charge beside it
  }
  return (
    <form onSubmit={check} noValidate className={inCart ? "mt-4 border-t border-stone-200 pt-4" : "mt-6"}>
      <label htmlFor="pincode-check" className="text-sm font-semibold">{inCart ? "Delivery pincode" : "Check delivery to your pincode"}</label>
      <div className="mt-2 flex max-w-sm gap-2">
        <input id="pincode-check" name="pincode" inputMode="numeric" maxLength={6} autoComplete="postal-code" placeholder="625001" defaultValue={pincode} onChange={() => setAnswer(null)} className="shop-input !mt-0 !py-2" />
        <button className="shop-button flex-none !px-5 !py-2">Check</button>
      </div>
      <p role="status" className={answer ? `mt-2 text-sm font-medium ${answer.good ? "text-emerald-700" : "text-red-700"}` : "sr-only"}>{answer?.text}</p>
    </form>
  );
}
