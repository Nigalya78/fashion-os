"use client";

import { useEffect, useRef } from "react";

/** Takes items that are no longer sold out of the cart, so the count in the header is true. */
export function TidyCart({ gone }: { gone: string[] }) {
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      // One at a time: each reply rewrites the cart cookie.
      for (const variantId of gone) {
        const response = await fetch("/cart/update", { method: "POST", body: new URLSearchParams({ variantId, quantity: "0" }) }).catch(() => null);
        if (!response?.ok) return;
      }
      window.location.replace("/cart?notice=gone");
    })();
  }, [gone]);
  return null;
}
