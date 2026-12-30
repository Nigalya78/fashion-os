"use client";

import { Button } from "@fashionos/ui";
import { useState, useTransition } from "react";
import { removeShopImageAction, uploadShopImageAction } from "@/app/shop-actions";
import { Picker, send } from "./photos";

/** The logo or the home page banner. */
export function ShopImage({ storeSlug, which, url }: { storeSlug: string; which: "logo" | "banner"; url: string }) {
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const run = (work: () => Promise<{ error?: string } | void>) =>
    start(async () => setError((await work().catch(() => ({ error: "Something went wrong. Try again." })))?.error ?? ""));
  return (
    <div className="space-y-2">
      {url && <img src={url} alt={`Your ${which}`} className={`rounded-lg border border-stone-200 object-cover ${which === "logo" ? "h-20 w-20" : "aspect-[16/9] w-full max-w-sm"}`} />}
      <div className="flex flex-wrap items-center gap-2">
        <Picker label={`${url ? "Change" : "Add"} ${which === "logo" ? "logo" : "picture"}`} busy={busy} onPick={(files) => run(() => send(files, (form) => uploadShopImageAction(storeSlug, which, form)))} />
        {url && <Button type="button" variant="danger" disabled={busy} onClick={() => run(() => removeShopImageAction(storeSlug, which))}>Remove</Button>}
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
