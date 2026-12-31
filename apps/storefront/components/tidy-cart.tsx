"use client";

import { useEffect, useRef, useState } from "react";

/** Takes items that are no longer sold out of the cart, so the count in the header is true. */
export function TidyCart({ gone }: { gone: string[] }) {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const started = useRef(-1);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    const leave = () => void (here.current = false);
    if (started.current === attempt) return leave;
    started.current = attempt;
    void (async () => {
      // One at a time: each reply rewrites the cart cookie.
      for (const variantId of gone) {
        const response = await fetch("/cart/update", { method: "POST", body: new URLSearchParams({ variantId, quantity: "0" }) }).catch(() => null);
        // The shopper has moved on: do not pull them back.
        if (!here.current) return;
        if (!response?.ok) return setFailed(true);
      }
      window.location.replace("/cart?notice=gone");
    })();
    return leave;
  }, [gone, attempt]);

  return failed && (
    <p role="alert" className="my-4 text-sm">
      Something in your cart is no longer sold, and we could not remove it.{" "}
      <button type="button" className="font-semibold underline" onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>Try again</button>
    </p>
  );
}
