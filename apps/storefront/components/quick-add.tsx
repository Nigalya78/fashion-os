"use client";

import { BagIcon } from "@fashionos/ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

const problems: Record<string, string> = {
  stock: "No more in stock",
  full: "Your cart is full",
  unavailable: "No longer available",
};

/** Adds to the cart without leaving the list. A plain form until the script has loaded. */
export function QuickAdd({ variantId, name, className }: { variantId: string; name: string; className: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ text: string; added: boolean } | null>(null);

  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(null), 5000);
    return () => clearTimeout(timer);
  }, [said]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = new FormData(event.currentTarget);
    setBusy(true);
    const response = await fetch("/cart/add", { method: "POST", body, headers: { accept: "application/json" } }).catch(() => null);
    const reply: { notice: string | null } | null = response?.ok ? await response.json().catch(() => null) : null;
    setBusy(false);
    if (!reply) return setSaid({ text: "Could not add. Try again", added: false });
    setSaid(reply.notice ? { text: problems[reply.notice] ?? "Could not add", added: false } : { text: "Added", added: true });
    router.refresh(); // the count in the header
  }

  return (
    <>
      <span role="status" className="sr-only">{said && `${name}: ${said.text}`}</span>
      {said?.added ? (
        <Link href="/cart" className={`${className} bg-emerald-700 text-white`}>Added ✓ View cart</Link>
      ) : (
        <form action="/cart/add" method="post" onSubmit={submit}>
          <input type="hidden" name="variantId" value={variantId} />
          <input type="hidden" name="quantity" value={1} />
          <button disabled={busy} className={`${className} bg-[var(--shop-primary)] text-white hover:brightness-110`}>
            {said ? said.text : <><BagIcon className="h-4 w-4" /> Add to cart</>}
          </button>
        </form>
      )}
    </>
  );
}
