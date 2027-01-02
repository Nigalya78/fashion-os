"use client";

import { formatPaise } from "@fashionos/core/money";
import { usePayWindow } from "@fashionos/ui/pay-window";
import { useRef } from "react";

/** Opens Razorpay's own window. What it says is not trusted: the order page asks Razorpay again. */
export function PayOnline({ keyId, providerOrderId, amountPaise, number, seconds, address, shopName, back }: {
  keyId: string; providerOrderId: string; amountPaise: number; number: number; seconds: number; address: Record<string, string>; shopName: string; back: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const { state, open } = usePayWindow({
    keyId, providerOrderId, amountPaise, seconds, back, name: shopName, description: `Order #${number}`,
    prefill: { name: address.name, contact: `+91${address.phone}` },
    color: () => (box.current ? getComputedStyle(box.current).getPropertyValue("--shop-primary").trim() : undefined),
  });

  return (
    <div ref={box} className="shop-panel mt-6 text-stone-900">
      {keyId.startsWith("rzp_test_") && <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Test payment: no real money is taken.</p>}
      {state === "failed" ? (
        <>
          <p role="alert">The payment window could not open. Check your connection and try again.</p>
          <button type="button" onClick={() => window.location.reload()} className="shop-button mt-5 w-full">Try again</button>
        </>
      ) : (
        <button type="button" onClick={open} disabled={state !== "ready"} className="shop-button w-full">
          {state === "loading" ? "Opening…" : state === "done" ? "Checking your payment…" : `Pay ${formatPaise(amountPaise)}`}
        </button>
      )}
      <p className="mt-4 text-sm text-stone-600">UPI, cards and net banking, handled safely by Razorpay. The shop never sees your card details.</p>
      <a href={back} className="mt-3 inline-block py-2 text-sm font-semibold underline underline-offset-4">Pay later and see the order</a>
    </div>
  );
}
