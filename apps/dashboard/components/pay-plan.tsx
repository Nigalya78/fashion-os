"use client";

import { formatPaise } from "@fashionos/core/money";
import { Button } from "@fashionos/ui";
import { usePayWindow } from "@fashionos/ui/pay-window";

export function PayPlan({ keyId, providerOrderId, amountPaise, what, email, shop, back }: {
  keyId: string; providerOrderId: string; amountPaise: number; what: string; email: string; shop: string; back: string;
}) {
  const { state, open } = usePayWindow({
    keyId, providerOrderId, amountPaise, back, name: "FashionOS", description: `${shop}: ${what}`, prefill: { email }, color: () => "#8f2a56",
  });
  if (state === "failed") {
    return (
      <>
        <p role="alert" className="mb-4 text-sm">The payment window could not open. Check your connection and try again.</p>
        <Button type="button" onClick={() => window.location.reload()}>Try again</Button>
      </>
    );
  }
  return (
    <>
      {keyId.startsWith("rzp_test_") && <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Test payment: no real money is taken.</p>}
      <Button type="button" onClick={open} disabled={state !== "ready"} className="w-full py-2.5">
        {state === "loading" ? "Opening…" : state === "done" ? "Checking your payment…" : `Pay ${formatPaise(amountPaise)}`}
      </Button>
      <p className="mt-4 text-sm text-stone-500">UPI, cards and net banking, handled safely by Razorpay.</p>
    </>
  );
}
