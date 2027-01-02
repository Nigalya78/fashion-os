"use client";

import { formatPaise } from "@fashionos/core/money";
import { useCallback, useEffect, useRef, useState } from "react";

interface Window_ { Razorpay?: new (options: object) => { open(): void } }
const SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";

/** Opens Razorpay's own window. What it says is not trusted: the order page asks Razorpay again. */
export function PayOnline({ keyId, providerOrderId, amountPaise, number, seconds, address, shopName, back }: {
  keyId: string; providerOrderId: string; amountPaise: number; number: number; seconds: number; address: Record<string, string>; shopName: string; back: string;
}) {
  const [state, setState] = useState<"loading" | "ready" | "done" | "failed">("loading");
  const box = useRef<HTMLDivElement>(null);
  const opened = useRef(Date.now());

  const open = useCallback(() => {
    const { Razorpay } = window as Window_;
    if (!Razorpay) return setState("failed");
    new Razorpay({
      key: keyId, order_id: providerOrderId, amount: amountPaise, currency: "INR",
      name: shopName, description: `Order #${number}`,
      prefill: { name: address.name, contact: `+91${address.phone}` },
      theme: { color: box.current ? getComputedStyle(box.current).getPropertyValue("--shop-primary").trim() : undefined },
      timeout: Math.max(60, seconds - Math.round((Date.now() - opened.current) / 1000)),
      handler: () => {
        setState("done");
        window.location.assign(back);
      },
    }).open();
  }, [keyId, providerOrderId, amountPaise, shopName, number, address, seconds, back]);

  useEffect(() => {
    if ((window as Window_).Razorpay) return setState("ready");
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.onload = () => {
      setState("ready");
      open();
    };
    script.onerror = () => setState("failed");
    document.head.append(script);
    return () => {
      script.onload = script.onerror = null;
      script.remove();
    };
    // Once per visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
