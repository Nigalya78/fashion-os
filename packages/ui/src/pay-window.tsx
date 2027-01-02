"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface Window_ { Razorpay?: new (options: object) => { open(): void } }
const SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";

/** Loads Razorpay's own window and opens it once. What it says is not trusted: the page it goes back to asks Razorpay's server. */
export function usePayWindow({ keyId, providerOrderId, amountPaise, name, description, prefill, color, seconds, back }: {
  keyId: string; providerOrderId: string; amountPaise: number; name: string; description: string; prefill?: object;
  /** Read when the window opens. */
  color?: () => string | undefined; seconds?: number; back: string;
}) {
  const [state, setState] = useState<"loading" | "ready" | "done" | "failed">("loading");
  const opened = useRef(Date.now());

  const open = useCallback(() => {
    const { Razorpay } = window as Window_;
    if (!Razorpay) return setState("failed");
    new Razorpay({
      key: keyId, order_id: providerOrderId, amount: amountPaise, currency: "INR", name, description, prefill, theme: { color: color?.() },
      ...(seconds && { timeout: Math.max(60, seconds - Math.round((Date.now() - opened.current) / 1000)) }),
      handler: () => {
        setState("done");
        window.location.assign(back);
      },
    }).open();
  }, [keyId, providerOrderId, amountPaise, name, description, prefill, color, seconds, back]);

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

  return { state, open };
}
