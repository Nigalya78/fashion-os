"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";

/** Saves a product to the wishlist. A plain form, so it works before the script loads. */
export function HeartButton({ productId, saved, label = false, className = "" }: {
  productId: string; saved: boolean; label?: boolean; className?: string;
}) {
  const router = useRouter();
  const [on, setOn] = useState(saved);
  const [busy, start] = useTransition();
  // The same product can be on the page twice; follow what the server says.
  const [seen, setSeen] = useState(saved);
  if (seen !== saved) {
    setSeen(saved);
    setOn(saved);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = new FormData(event.currentTarget);
    setOn(!on);
    start(async () => {
      const response = await fetch("/wishlist/toggle", { method: "POST", body, headers: { accept: "application/json" } }).catch(() => null);
      if (!response?.ok) setOn(on);
      router.refresh(); // the count in the header
    });
  }

  return (
    <form action="/wishlist/toggle" method="post" onSubmit={submit} className={className}>
      <input type="hidden" name="productId" value={productId} />
      <button disabled={busy} aria-pressed={on} aria-label={label ? undefined : on ? "Remove from wishlist" : "Add to wishlist"}
        className={label
          ? "flex w-full items-center justify-center gap-2 rounded-[var(--shop-button-radius)] border border-current/20 px-4 py-2.5 text-sm font-semibold hover:border-[var(--shop-primary)]"
          : "flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-stone-700 shadow hover:text-[var(--shop-primary)]"}>
        <svg viewBox="0 0 24 24" aria-hidden className={`h-5 w-5 ${on ? "fill-[var(--shop-primary)] stroke-[var(--shop-primary)]" : "fill-none stroke-current"}`} strokeWidth={1.7}>
          <path d="M12 20s-8-4.6-8-10.4A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.6C20 15.4 12 20 12 20z" />
        </svg>
        {label && (on ? "Saved to wishlist" : "Add to wishlist")}
      </button>
    </form>
  );
}
