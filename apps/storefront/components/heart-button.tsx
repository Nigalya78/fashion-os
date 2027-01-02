"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { postInTurn } from "@/lib/queue";

/** Saves a product to the wishlist. A plain form, so it works before the script loads. */
export function HeartButton({ productId, saved, large = false, className = "" }: {
  productId: string; saved: boolean; large?: boolean; className?: string;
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
      const response = await postInTurn("/wishlist/toggle", body);
      if (!response?.ok) setOn(on);
      // Offline, a refresh would reload the page.
      if (response) router.refresh(); // the count in the header
    });
  }

  return (
    <form action="/wishlist/toggle" method="post" onSubmit={submit} className={className}>
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="saved" value={on ? "0" : "1"} />
      <button disabled={busy} aria-pressed={on} aria-label={on ? "Remove from wishlist" : "Add to wishlist"} title={on ? "Saved to wishlist" : "Add to wishlist"}
        className={`flex items-center justify-center rounded-full bg-white/95 text-stone-700 shadow transition-transform hover:text-[var(--shop-primary)] active:scale-90 ${large ? "h-11 w-11 border border-stone-200" : "h-9 w-9"}`}>
        <svg viewBox="0 0 24 24" aria-hidden className={`${large ? "h-6 w-6" : "h-5 w-5"} ${on ? "fill-[var(--shop-primary)] stroke-[var(--shop-primary)]" : "fill-none stroke-current"}`} strokeWidth={1.7}>
          <path d="M12 20s-8-4.6-8-10.4A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.6C20 15.4 12 20 12 20z" />
        </svg>
      </button>
    </form>
  );
}
