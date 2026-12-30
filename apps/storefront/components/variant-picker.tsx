"use client";

import { formatPaise, percentOff } from "@fashionos/core/money";
import { useEffect, useState } from "react";

export interface Option {
  id: string; colour: string; colourHex: string; size: string; extra: string;
  pricePaise: number; mrpPaise: number | null; stock: number;
}

type Kind = "colour" | "size" | "extra";

/**
 * Colour, then size, then the seller's own type: a few buttons instead of a long list.
 * Choices that do not exist or are sold out are crossed out.
 */
export function VariantPicker({ options, optionName, maxQuantity, children }: {
  options: Option[]; optionName: string; maxQuantity: number; children?: React.ReactNode;
}) {
  const [chosen, setChosen] = useState<Option>(() => options.find((o) => o.stock > 0) ?? options[0]!);
  const [quantity, setQuantity] = useState(1);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  // Tells the photo gallery beside this form.
  useEffect(() => { window.dispatchEvent(new CustomEvent("variantchange", { detail: chosen })); }, [chosen]);

  const kinds = (["colour", "size", "extra"] as const).filter((k) => options.some((o) => o[k]));
  // A blank is a choice too when other items have a value, or it could never be picked.
  const values = (kind: Kind) => [...new Set(options.map((o) => o[kind]))];
  const named = (kind: Kind, value: string) => {
    if (value) return value;
    const blank = kind === "size" ? "One size" : "Standard";
    return options.some((o) => o[kind].toLowerCase() === blank.toLowerCase()) ? `${blank} (other)` : blank;
  };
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
            <s className="ml-3 text-lg font-normal text-current opacity-50">{formatPaise(chosen.mrpPaise!)}</s>
            <span className="ml-3 text-base text-emerald-700">{off}% off</span>
          </>
        )}
      </p>

      <form action="/cart/add" method="post" className="mt-7 space-y-5">
        <input type="hidden" name="variantId" value={chosen.id} />
        {kinds.map((kind) => (
          <fieldset key={kind}>
            <legend className="mb-2 text-sm font-semibold">
              {kind === "colour" ? "Colour" : kind === "size" ? "Size" : optionName || "Type"}
              <span className="ml-2 font-normal opacity-60">{named(kind, chosen[kind])}</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {values(kind).map((value) => {
                const target = matching(kind, value);
                const hex = kind === "colour" ? options.find((o) => o.colour === value)?.colourHex : "";
                const active = chosen[kind] === value;
                return (
                  <label key={value} title={target.stock ? named(kind, value) : `${named(kind, value)}: sold out`}
                    className={`relative flex min-w-12 cursor-pointer items-center justify-center gap-2 rounded-[min(var(--shop-radius),0.75rem)] border bg-white px-4 py-2.5 text-sm font-medium text-stone-900 ${active ? "border-[var(--shop-primary)] ring-2 ring-[var(--shop-primary)]" : "border-stone-300"} ${target.stock ? "" : "text-stone-400 line-through"}`}>
                    <input type="radio" name={kind} value={value} checked={active} onChange={() => { setChosen(target); setQuantity(1); }} className="sr-only" />
                    {hex && <span aria-hidden className="h-4 w-4 flex-none rounded-full border border-black/10" style={{ background: hex }} />}
                    {named(kind, value)}
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}

        {chosen.stock > 0 ? (
          <>
            {chosen.stock <= 3 && <p className="text-sm font-semibold text-red-700">Only {chosen.stock} left</p>}
            <div className="flex items-center gap-4">
              <span className="text-sm font-semibold">Quantity</span>
              <div className="flex items-center rounded-[var(--shop-button-radius)] border border-stone-300 bg-white text-stone-900">
                <button type="button" aria-label="One less" disabled={count <= 1} onClick={() => setQuantity(count - 1)} className={stepper}>−</button>
                <input readOnly name="quantity" value={count} aria-label="Quantity" className="w-10 bg-transparent text-center font-semibold" />
                <button type="button" aria-label="One more" disabled={count >= most} onClick={() => setQuantity(count + 1)} className={stepper}>+</button>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <button disabled={!ready} className="shop-button !bg-white !text-[var(--shop-primary)] ring-2 ring-inset ring-[var(--shop-primary)]">Add to cart</button>
              <button disabled={!ready} name="next" value="checkout" className="shop-button">Buy now</button>
            </div>
          </>
        ) : <p className="rounded-lg bg-stone-100 px-4 py-3 text-sm font-semibold text-stone-700">This choice is sold out.</p>}
      </form>
      {children}
    </>
  );
}
