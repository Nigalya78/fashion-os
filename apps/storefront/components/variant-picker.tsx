"use client";

import { formatPaise, percentOff } from "@fashionos/core/money";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { postInTurn } from "@/lib/queue";
import { openCart } from "./cart-drawer";

export interface Option {
  id: string; colour: string; colourHex: string; size: string; extra: string;
  pricePaise: number; mrpPaise: number | null; stock: number;
}

type Kind = "colour" | "size" | "extra";

/**
 * Colour, then size, then the seller's own type: a few buttons instead of a long list.
 * Choices that do not exist or are sold out are crossed out.
 */
export function VariantPicker({ options, optionName, maxQuantity, sizeGuide = false, ask = "", children }: {
  options: Option[]; optionName: string; maxQuantity: number; sizeGuide?: boolean;
  /** A WhatsApp link asking the shop to say when it is back. The choice is added to it. */
  ask?: string; children?: React.ReactNode;
}) {
  const [picked, setChosen] = useState<Option>(() => options.find((o) => o.stock > 0) ?? options[0]!);
  // The stock may have changed since it was picked; one the shop has removed counts as sold out.
  const chosen = options.find((o) => o.id === picked.id) ?? { ...picked, stock: 0 };
  const [quantity, setQuantity] = useState(1);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  // Tells the photo gallery beside this form.
  useEffect(() => { window.dispatchEvent(new CustomEvent("variantchange", { detail: picked })); }, [picked]);

  const router = useRouter();
  const [busy, setBusy] = useState(false);
  // Kept with the option it is about, so a late answer is not shown against another one.
  const [reply, setReply] = useState<{ text: string; added: boolean; about: string } | null>(null);
  const said = reply?.about === chosen.id ? reply : null;

  /** Adding stays on the page; "Buy now" is a normal post that goes on to checkout. */
  async function submit(event: FormEvent<HTMLFormElement>) {
    const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (button?.value === "checkout") return;
    event.preventDefault();
    const body = new FormData(event.currentTarget);
    const about = chosen.id;
    setReply(null);
    setBusy(true);
    const response = await postInTurn("/cart/add", body);
    const answer: { notice: string | null } | null = response?.ok ? await response.json().catch(() => null) : null;
    setBusy(false);
    if (!answer) return setReply({ text: "Could not add. Check your connection and try again.", added: false, about });
    const problem = answer.notice && ({ stock: "We added as many as we can.", full: "Your cart is full.", unavailable: "That is no longer available." }[answer.notice] ?? "Could not add.");
    setReply({ text: problem || "Added to your cart", added: !problem, about });
    if (!problem) openCart();
    router.refresh(); // the count in the header
  }

  // The bar at the bottom of a phone, once the real buttons are out of view.
  const buttons = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  const inStock = chosen.stock > 0;
  useEffect(() => {
    if (!buttons.current) return setAway(false);
    const watch = new IntersectionObserver(([entry]) => setAway(!entry!.isIntersecting));
    watch.observe(buttons.current);
    return () => watch.disconnect();
  }, [inStock]);

  const kinds = (["colour", "size", "extra"] as const).filter((k) => options.some((o) => o[k]));
  // A blank is a choice too when other items have a value, or it could never be picked.
  const values = (kind: Kind) => [...new Set(options.map((o) => o[kind]))];
  const named = (kind: Kind, value: string) => {
    if (value) return value;
    const blank = kind === "size" ? "One size" : "Standard";
    return options.some((o) => o[kind].toLowerCase() === blank.toLowerCase()) ? `${blank} (other)` : blank;
  };
  const label = (kind: Kind) => (kind === "colour" ? "Colour" : kind === "size" ? "Size" : optionName || "Type");
  /** Keep the earlier choices; follow the new one as closely as the stock allows. */
  const matching = (kind: Kind, value: string) => {
    const earlier = kinds.slice(0, kinds.indexOf(kind));
    const list = options.filter((o) => o[kind] === value && earlier.every((k) => o[k] === chosen[k]));
    const score = (o: Option) => (o.stock > 0 ? 10 : 0) + kinds.filter((k) => o[k] === chosen[k]).length;
    return list.sort((a, b) => score(b) - score(a))[0] ?? options.find((o) => o[kind] === value)!;
  };
  const off = percentOff(chosen.pricePaise, chosen.mrpPaise);
  const most = Math.max(1, Math.min(maxQuantity, chosen.stock));
  const count = Math.min(quantity, most);
  const stepper = "h-11 w-11 text-lg disabled:opacity-30";

  return (
    <>
      <p className="mt-3 text-3xl font-semibold tabular-nums text-[var(--shop-primary)]" aria-live="polite">
        {formatPaise(chosen.pricePaise)}
        {off > 0 && (
          <>
            <s className="ml-3 text-lg font-normal text-current opacity-75">{formatPaise(chosen.mrpPaise!)}</s>
            <span className="ml-3 text-base text-emerald-700">{off}% off</span>
          </>
        )}
      </p>

      <form id="buy" action="/cart/add" method="post" onSubmit={submit} className="mt-7 space-y-5">
        <input type="hidden" name="variantId" value={chosen.id} />
        {kinds.map((kind) => (
          <fieldset key={kind}>
            <legend className="mb-2 text-sm font-semibold">
              {label(kind)}
              <span className="ml-2 font-normal opacity-75">{named(kind, chosen[kind])}</span>
            </legend>
            <div className="pd-row flex flex-wrap items-center gap-2">
              {values(kind).map((value) => {
                const target = matching(kind, value);
                const hex = kind === "colour" ? options.find((o) => o.colour === value)?.colourHex : "";
                const active = chosen[kind] === value;
                return (
                  <label key={value} title={target.stock ? named(kind, value) : `${named(kind, value)}: sold out`}
                    className={`relative flex min-w-12 cursor-pointer items-center justify-center gap-2 rounded-[min(var(--shop-radius),0.75rem)] border bg-white px-4 py-2.5 text-sm font-medium text-stone-900 ${active ? "border-[var(--shop-primary)] ring-2 ring-[var(--shop-primary)]" : "border-stone-300"} ${target.stock ? "" : "text-stone-500 line-through"}`}>
                    <input type="radio" name={kind} value={value} checked={active} onChange={() => { setChosen(target); setQuantity(1); }} className="sr-only" />
                    {hex && <span aria-hidden className="h-5 w-5 flex-none rounded-full border border-black/10" style={{ background: hex }} />}
                    {named(kind, value)}
                  </label>
                );
              })}
              {sizeGuide && kind === "size" && (
                <button type="button" popoverTarget="size-guide" className="px-2 py-2 text-sm font-semibold text-[var(--shop-primary)] underline underline-offset-4">Size guide</button>
              )}
            </div>
          </fieldset>
        ))}
        {sizeGuide && !kinds.includes("size") && (
          <button type="button" popoverTarget="size-guide" className="py-2 text-sm font-semibold text-[var(--shop-primary)] underline underline-offset-4">Size guide</button>
        )}

        {chosen.stock > 0 ? (
          <>
            {chosen.stock <= 3 && <p className="text-sm font-semibold text-red-700">Only {chosen.stock} left</p>}
            <div className="pd-row flex items-center gap-4">
              <span className="text-sm font-semibold">Quantity</span>
              <div className="flex items-center rounded-[var(--shop-button-radius)] border border-stone-300 bg-white text-stone-900">
                <button type="button" aria-label="One less" disabled={count <= 1} onClick={() => setQuantity(count - 1)} className={stepper}>−</button>
                <input readOnly name="quantity" value={count} aria-label="Quantity" className="w-10 bg-transparent text-center font-semibold" />
                <button type="button" aria-label="One more" disabled={count >= most} onClick={() => setQuantity(count + 1)} className={stepper}>+</button>
              </div>
            </div>
            <div ref={buttons} className="grid gap-3 sm:grid-cols-2">
              <button disabled={!ready || busy} className="shop-button !bg-white !text-[var(--shop-primary)] ring-2 ring-inset ring-[var(--shop-primary)]">Add to cart</button>
              <button disabled={!ready || busy} name="next" value="checkout" className="shop-button">Buy now</button>
            </div>
          </>
        ) : (
          <div className="rounded-lg bg-stone-100 px-4 py-3 text-sm text-stone-700">
            <p className="font-semibold">{options.some((o) => o.stock > 0) ? "This choice is sold out." : "This is sold out."}</p>
            {ask && (
              <a href={`${ask}${encodeURIComponent(kinds.length ? ` I want ${kinds.map((kind) => `${label(kind)}: ${named(kind, chosen[kind])}`).join(", ")}.` : "")}`}
                target="_blank" rel="noreferrer" className="shop-button mt-3 !bg-emerald-700">Tell me when it is back</a>
            )}
          </div>
        )}
        <p role="status" className={said ? `rounded-lg px-4 py-3 text-sm font-medium ${said.added ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-900"}` : "sr-only"}>
          {said?.text} {said?.added && <Link href="/cart" className="ml-2 font-bold underline">View cart</Link>}
        </p>
      </form>
      {away && inStock && (
        <div className="buy-bar fixed inset-x-0 bottom-[3.3rem] z-20 flex items-center gap-2 border-t border-stone-200 bg-white px-3 py-2 text-stone-900 md:hidden">
          <p className="mr-auto min-w-0 leading-tight">
            <span className="block truncate text-base font-bold tabular-nums">{formatPaise(chosen.pricePaise)}</span>
            <span className={`block text-xs ${said && !said.added ? "font-medium text-red-700" : "truncate text-stone-500"}`}>{said ? (said.added ? "Added ✓" : said.text) : [chosen.colour, chosen.size, chosen.extra].filter(Boolean).join(" · ")}</span>
          </p>
          <button form="buy" disabled={!ready || busy} className="shop-button !bg-white !px-4 !py-2.5 !text-xs !text-[var(--shop-primary)] ring-2 ring-inset ring-[var(--shop-primary)]">Add to cart</button>
          <button form="buy" name="next" value="checkout" disabled={!ready || busy} className="shop-button !px-4 !py-2.5 !text-xs">Buy now</button>
        </div>
      )}
      {children}
    </>
  );
}
