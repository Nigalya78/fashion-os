"use client";

import { Button } from "@fashionos/ui";
import { useState, useTransition } from "react";
import { createShopperLinkAction } from "@/app/shop-actions";

/** For a customer who forgot their password. It goes to their own number, so only they can use it. */
export function PasswordLink({ storeSlug, phone, name, shopName }: { storeSlug: string; phone: string; name: string; shopName: string }) {
  const [href, setHref] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const make = () => start(async () => {
    const result = await createShopperLinkAction(storeSlug, phone);
    setError(result.error ?? "");
    if (result.link) setHref(`https://wa.me/91${phone}?text=${encodeURIComponent(`Hello ${name}, use this link to choose a new password for ${shopName}. It works once, for 24 hours: ${result.link}`)}`);
  });
  if (href) return <a href={href} target="_blank" rel="noreferrer" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800 hover:underline">Send link on WhatsApp</a>;
  return (
    <>
      <Button type="button" variant="secondary" onClick={make} disabled={busy}>New password link</Button>
      {error && <span role="alert" className="block text-xs text-red-700">{error}</span>}
    </>
  );
}
