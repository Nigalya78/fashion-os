"use client";

import { palettes, styles, themeCssVariables, themeFromChoice, type PaletteId, type StyleId } from "@fashionos/themes";
import { BagIcon, SearchIcon } from "@fashionos/ui";
import { useState, type CSSProperties, type ReactNode } from "react";
import { Garment } from "./garment";

const pieces = [["Kanchi silk saree", "₹4,999"], ["Anarkali kurti", "₹1,499"], ["Festive lehenga", "₹7,499"]] as const;

/** The visitor's own shop name in each design and colour, with the settings real shops use. */
export function TryDesigns({ signUp, children }: { signUp: string; children: ReactNode }) {
  const [name, setName] = useState("");
  const [style, setStyle] = useState<StyleId>("classic");
  const [palette, setPalette] = useState<PaletteId | "own">("maroon");
  const [own, setOwn] = useState("#1d4ed8");
  const theme = themeFromChoice({ palette, colour: own, style, letters: "" });
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-16">
      <div>
        {children}
        <form action={signUp} className="mt-8 max-w-md space-y-5" onSubmit={(e) => { e.preventDefault(); window.location.assign(signUp); }}>
          <label className="block text-sm font-semibold">Type your shop&apos;s name
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={32} placeholder="Meenakshi Boutique" autoComplete="off"
              className="mt-1.5 block w-full rounded-lg border border-stone-300 bg-white px-4 py-3 text-lg font-normal placeholder:text-stone-500 focus:outline-2 focus:outline-offset-1 focus:outline-brand-600" />
          </label>
          <fieldset>
            <legend className="text-sm font-semibold">Design</legend>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {styles.map((s) => (
                <label key={s.id} className="cursor-pointer rounded-lg border border-stone-300 bg-white py-2.5 text-center text-sm font-medium has-[:checked]:border-brand-600 has-[:checked]:bg-brand-600 has-[:checked]:text-white has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-600">
                  <input type="radio" name="design" className="sr-only" checked={s.id === style} onChange={() => setStyle(s.id)} />{s.name}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-sm font-semibold">Colour</legend>
            <div className="mt-1.5 flex flex-wrap gap-3">
              {palettes.map((p) => (
                <label key={p.id} title={p.name} className="relative h-10 w-10 cursor-pointer rounded-full ring-offset-2 ring-offset-brand-50 has-[:checked]:ring-2 has-[:checked]:ring-stone-900 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-brand-600" style={{ background: p.primaryColor }}>
                  <input type="radio" name="colour" aria-label={p.name} className="sr-only" checked={p.id === palette} onChange={() => setPalette(p.id)} />
                </label>
              ))}
              {/* Opens the phone's or computer's own colour picker. */}
              <label title="Any colour" className={`relative flex h-10 items-center gap-2 rounded-full border bg-white pl-1 pr-4 text-sm font-medium focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-600 ${palette === "own" ? "border-stone-900 ring-1 ring-stone-900" : "border-stone-300"}`}>
                <span aria-hidden className="h-8 w-8 rounded-full" style={{ background: palette === "own" ? own : "conic-gradient(#e11d48, #f59e0b, #16a34a, #0891b2, #4f46e5, #c026d3, #e11d48)" }} />
                Any colour
                <input type="color" aria-label="Any colour" value={own} onClick={() => setPalette("own")} onChange={(e) => { setOwn(e.target.value); setPalette("own"); }} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
              </label>
            </div>
          </fieldset>
          <button type="submit" className="w-full rounded-lg bg-brand-600 px-6 py-3.5 font-semibold text-white hover:bg-brand-700 sm:w-auto">Open your shop</button>
        </form>
      </div>

      <figure>
        <div data-template={style} style={themeCssVariables(theme) as CSSProperties} className="@container overflow-hidden rounded-xl border border-stone-300 bg-[var(--shop-background)] font-[family-name:var(--shop-font)] text-[var(--shop-text)] shadow-2xl shadow-brand-900/20">
          <Shop name={name.trim() || "Meenakshi Boutique"} style={style} />
        </div>
        <figcaption className="mt-3 text-center text-sm text-stone-600">A small copy. Your real shop has your photos, and all its pages.</figcaption>
      </figure>
    </div>
  );
}

function Shop({ name, style }: { name: string; style: StyleId }) {
  const shape = { modern: "", classic: "rounded-t-full", soft: "rounded-2xl" }[style];
  const icons = <span aria-hidden className="ml-auto flex gap-2.5"><SearchIcon className="h-4 w-4" /><BagIcon className="h-4 w-4" /></span>;
  const title = <p className="shop-heading min-w-0 truncate text-base font-bold text-[var(--shop-primary)] @md:text-xl">{name}</p>;
  const button = <span className="mt-4 inline-block rounded-[var(--shop-button-radius)] bg-[var(--shop-primary)] px-4 py-2 text-xs font-semibold text-white">Shop now</span>;
  const art = (garment: string, className: string) => <Garment names={[garment]} seed={garment} className={className} />;
  return (
    <>
      <div className={style === "soft" ? "p-3" : "border-b border-[var(--shop-primary)]/20 bg-white"}>
        <div className={`flex items-center gap-4 px-4 py-3 ${style === "soft" ? "rounded-full bg-white shadow-md" : ""}`}>
          {title}
          <span aria-hidden className="hidden gap-4 text-xs @lg:flex"><span>Shop</span><span>Categories</span><span>Contact</span></span>
          {icons}
        </div>
      </div>

      {style === "modern" && (
        <div className="relative">
          {art("Kanchi silk saree", "h-64 w-full !justify-end pr-[8%] @md:h-80")}
          <div className="absolute inset-y-0 left-0 flex w-3/5 flex-col items-start justify-end p-5">
            <p className="text-2xl font-medium uppercase leading-none @md:text-4xl">New this season</p>
            {button}
          </div>
        </div>
      )}
      {style === "classic" && (
        <div className="grid grid-cols-[1.1fr_1fr] items-center gap-4 p-5 @md:p-7">
          <div className="border border-[var(--shop-primary)]/40 bg-white px-3 py-7 text-center">
            <p className="text-[10px] uppercase tracking-[0.2em]">The wedding edit</p>
            <p className="shop-heading mt-2 text-2xl font-semibold leading-tight text-[var(--shop-primary)] @md:text-4xl">Silks for every function</p>
            {button}
          </div>
          {art("Kanchi silk saree", "h-56 rounded-t-full @md:h-72")}
        </div>
      )}
      {style === "soft" && (
        <div className="mx-3 grid grid-cols-[1.1fr_1fr] items-end overflow-hidden rounded-3xl bg-[var(--shop-primary)]/10">
          <div className="self-center p-5">
            <p className="shop-heading text-2xl font-extrabold leading-tight @md:text-4xl">Comfy, colourful, yours</p>
            {button}
          </div>
          {art("Festive lehenga", "mr-4 mt-4 h-56 rounded-t-full @md:h-72")}
        </div>
      )}

      <div className="grid grid-cols-3 gap-3 p-4 @md:gap-5 @md:p-5">
        {pieces.map(([piece, price]) => (
          <div key={piece} className={`min-w-0 ${style === "soft" ? "rounded-3xl bg-white p-2 shadow" : ""} ${style === "classic" ? "text-center" : ""}`}>
            {art(piece, `aspect-[3/4] w-full ${shape}`)}
            <p className="mt-2 break-words text-xs font-medium">{piece}</p>
            <p className="text-xs font-bold text-[var(--shop-primary)]">{price}</p>
          </div>
        ))}
      </div>
    </>
  );
}
