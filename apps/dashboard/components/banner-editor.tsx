"use client";

import { Button, Field, Select } from "@fashionos/ui";
import { useConfirm } from "@fashionos/ui/confirm";
import { useRef, useState, useTransition } from "react";
import {
  deleteBannerAction, removeBannerImageAction, saveBannerAction, updateBannerAction, uploadBannerImageAction,
} from "@/app/shop-actions";
import { Optional } from "./optional";
import { Picker, send } from "./photos";

export interface EditorBanner {
  id: string;
  heading: string;
  text: string;
  button: string;
  link: string;
  from: string;
  to: string;
  imageUrl: string;
  active: boolean;
}

const ideas = [
  { heading: "Festive sale", text: "Special prices for the season.", button: "Shop the sale", link: "/shop?offer=1" },
  { heading: "New collection", text: "Fresh styles have just arrived.", button: "See what's new", link: "/shop" },
  { heading: "Wedding season", text: "Outfits for every celebration.", button: "Explore", link: "/shop" },
];

/** One banner: add it, or change one that is already there. */
export function BannerEditor({ storeSlug, banner, links, full }: {
  storeSlug: string; banner?: EditorBanner; links: { value: string; label: string }[];
  /** No room for another. Stays mounted so a message about the last one is not lost. */
  full?: boolean;
}) {
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [picture, setPicture] = useState<File | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const run = (work: () => Promise<{ error?: string } | void>) =>
    start(async () => {
      setError("");
      setSaved(false);
      const result = await work().catch(() => ({ error: "Something went wrong. Try again." }));
      if (result?.error) setError(result.error);
    });

  const save = (data: FormData) =>
    run(async () => {
      const result = await saveBannerAction(storeSlug, banner?.id ?? "", data);
      if (result.error) return result;
      // Caught here, so trying again cannot add the same banner twice.
      const sent = picture ? await send([picture], (photo) => uploadBannerImageAction(storeSlug, result.id, photo))
        .catch(() => ({ error: "Add it again under Edit this banner." })) : undefined;
      setPicture(null);
      if (banner) setSaved(true);
      else form.current?.reset();
      // The words are saved; only the picture needs choosing again.
      if (sent?.error) return { error: `The banner is saved, but not the picture. ${sent.error}` };
    });

  const fill = (idea: (typeof ideas)[number]) => {
    for (const [name, value] of Object.entries(idea)) {
      const input = form.current?.elements.namedItem(name);
      if (input instanceof HTMLInputElement || input instanceof HTMLSelectElement) input.value = value;
    }
  };

  if (full) {
    return (
      <div className="space-y-3 text-sm">
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-red-700">{error}</p>}
        <p className="text-stone-600">You have all the banners a shop can have. Remove one to add another.</p>
      </div>
    );
  }

  return (
    <form ref={form} className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(new FormData(e.currentTarget)); }}>
      {!banner && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-stone-500">
          Start from:
          {ideas.map((idea) => (
            <button key={idea.heading} type="button" onClick={() => fill(idea)} className="rounded-full border border-stone-300 px-3 py-1.5 font-medium text-stone-700 hover:border-brand-600 hover:text-brand-700">{idea.heading}</button>
          ))}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Big heading" name="heading" required maxLength={60} placeholder="Diwali sale: up to 40% off" defaultValue={banner?.heading} />
        <Field label="Smaller line" name="text" maxLength={140} placeholder="This week only" defaultValue={banner?.text} />
        <Select label="Tapping it opens" name="link" defaultValue={banner?.link ?? "/shop"}>
          {links.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
        </Select>
      </div>
      <Optional title="Dates and button" open={!!(banner?.from || banner?.to)}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Show from" name="from" type="date" defaultValue={banner?.from} />
          <Field label="Show until" name="to" type="date" defaultValue={banner?.to} />
          <Field label="Button words" name="button" maxLength={24} placeholder="Shop now" defaultValue={banner?.button} />
        </div>
      </Optional>
      <div className="flex flex-wrap items-center gap-2">
        <Picker label={picture ? "Picture chosen ✓" : banner?.imageUrl ? "Change picture" : "Add a picture"} busy={busy} onPick={([file]) => setPicture(file ?? null)} />
        {picture && <span className="max-w-40 truncate text-xs text-stone-500">{picture.name}</span>}
        {banner?.imageUrl && <Button type="button" variant="ghost" disabled={busy} onClick={() => run(() => removeBannerImageAction(storeSlug, banner.id))}>Remove picture</Button>}
      </div>
      <p className="text-xs text-stone-500">With no picture, the banner shows one of your products. Leave words out of the picture: they are added beside it.</p>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {saved && <p role="status" className="text-sm font-medium text-emerald-700">Saved.</p>}
      <Button type="submit" disabled={busy}>{busy ? "Working…" : banner ? "Save banner" : "Add banner"}</Button>
    </form>
  );
}

export function BannerActions({ storeSlug, banner, first }: { storeSlug: string; banner: EditorBanner; first: boolean }) {
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const { ask, dialog } = useConfirm();
  const run = (work: () => Promise<{ error?: string }>) =>
    start(async () => setError((await work().catch(() => ({ error: "Something went wrong. Try again." }))).error ?? ""));
  return (
    <div className="flex flex-wrap items-center gap-2">
      {dialog}
      {error && <p role="alert" className="w-full text-sm text-red-700">{error}</p>}
      <Button type="button" variant="secondary" disabled={busy} onClick={() => run(() => updateBannerAction(storeSlug, banner.id, banner.active ? "hide" : "show"))}>
        {banner.active ? "Hide" : "Show"}
      </Button>
      {!first && <Button type="button" variant="ghost" disabled={busy} onClick={() => run(() => updateBannerAction(storeSlug, banner.id, "first"))}>Move to front</Button>}
      <Button type="button" variant="danger" disabled={busy} onClick={async () => (await ask({ text: "Remove this banner?", yes: "Remove", danger: true })) && run(() => deleteBannerAction(storeSlug, banner.id))}>Remove</Button>
    </div>
  );
}
