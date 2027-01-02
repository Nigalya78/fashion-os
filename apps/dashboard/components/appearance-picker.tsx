"use client";

import { letters, paletteFrom, palettes, styles, type PaletteId, type StyleId, type Theme } from "@fashionos/themes";
import { Button, Card } from "@fashionos/ui";
import { useState } from "react";

const option = "flex cursor-pointer gap-3 rounded-lg border p-3 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50 border-stone-200";

export function AppearancePicker({ action, shopName, theme }: {
  action: (form: FormData) => Promise<void>; shopName: string; theme: Theme;
}) {
  const current = palettes.find((p) => p.primaryColor === theme.primaryColor);
  const [paletteId, setPalette] = useState<PaletteId | "own">(current?.id ?? "own");
  const [own, setOwn] = useState(theme.primaryColor);
  const [lettersId, setLetters] = useState(theme.letters);
  const [styleId, setStyle] = useState<StyleId>(theme.style);
  const colours = palettes.find((p) => p.id === paletteId) ?? paletteFrom(own);
  const darkened = paletteId === "own" && colours.primaryColor !== own.toLowerCase();
  const style = styles.find((s) => s.id === styleId)!;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
      <form action={action} className="space-y-6">
        <Card title="Colour palette">
          <fieldset className="grid gap-2 sm:grid-cols-2">
            <legend className="sr-only">Colour palette</legend>
            {palettes.map((p) => (
              <label key={p.id} className={`${option} items-center`}>
                <input type="radio" name="palette" value={p.id} required checked={p.id === paletteId}
                  onChange={() => setPalette(p.id)} className="accent-brand-600" />
                <span className="text-sm font-medium">{p.name}</span>
                <span aria-hidden className="ml-auto flex -space-x-1.5">
                  <span className="h-6 w-6 rounded-full ring-2 ring-white" style={{ background: p.primaryColor }} />
                  <span className="h-6 w-6 rounded-full border border-stone-200 ring-2 ring-white" style={{ background: p.backgroundColor }} />
                </span>
              </label>
            ))}
            <label className={`${option} items-center sm:col-span-2`}>
              <input type="radio" name="palette" value="own" checked={paletteId === "own"} onChange={() => setPalette("own")} className="accent-brand-600" />
              <span className="text-sm"><span className="block font-medium">Any colour you like</span><span className="block text-stone-600">Tap the box to pick one</span></span>
              <input type="color" name="colour" value={own} aria-label="Any colour you like" onChange={(e) => { setOwn(e.target.value); setPalette("own"); }}
                className="ml-auto h-11 w-24 flex-none cursor-pointer rounded border border-stone-300 bg-white p-0.5" />
            </label>
          </fieldset>
          {darkened && <p role="status" className="mt-3 flex items-center gap-2 text-sm text-stone-600"><span aria-hidden className="h-5 w-5 flex-none rounded-full" style={{ background: colours.primaryColor }} /> That colour is light, so we use a darker one. White words on your buttons stay easy to read.</p>}
        </Card>
        <Card title="Template">
          <fieldset className="space-y-2">
            <legend className="sr-only">Template</legend>
            {styles.map((s) => (
              <label key={s.id} className={`${option} items-start`}>
                <input type="radio" name="style" value={s.id} required checked={s.id === styleId}
                  onChange={() => setStyle(s.id)} className="mt-1 accent-brand-600" />
                <span>
                  <span className="block text-sm font-semibold">{s.name}</span>
                  <span className="block text-sm text-stone-600">{s.description}</span>
                </span>
              </label>
            ))}
          </fieldset>
        </Card>
        <Card title="Heading letters">
          <fieldset className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <legend className="sr-only">Heading letters</legend>
            {[{ id: "" as const, name: "The template's own", hint: "Chosen to go with it" }, ...letters].map((l) => (
              <label key={l.id} className={`${option} items-start`}>
                <input type="radio" name="letters" value={l.id} checked={l.id === lettersId} onChange={() => setLetters(l.id)} className="mt-1 accent-brand-600" />
                <span><span className="block text-sm font-semibold">{l.name}</span><span className="block text-sm text-stone-600">{l.hint}</span></span>
              </label>
            ))}
          </fieldset>
        </Card>
        <Button type="submit">Save appearance</Button>
      </form>

      <figure className="lg:sticky lg:top-6">
        <div aria-hidden className="overflow-hidden rounded-xl border border-stone-200 shadow-sm"
          style={{ background: colours.backgroundColor, color: colours.textColor, fontFamily: style.font }}>
          <Mockup template={styleId} shopName={shopName} primary={colours.primaryColor} />
        </div>
        <figcaption className="mt-2 text-center text-xs text-stone-500">How the home page is laid out. Save, then open your shop to see it.</figcaption>
      </figure>
    </div>
  );
}

/** A rough sketch of a home page: enough to tell the three apart. */
function Mockup({ template, shopName, primary }: { template: StyleId; shopName: string; primary: string }) {
  const tint = `${primary}1f`;
  const name = <span className="truncate text-sm font-bold" style={{ color: primary }}>{shopName}</span>;
  const dots = <span className="flex gap-1">{[0, 1].map((i) => <span key={i} className="h-3 w-3 rounded-full" style={{ background: tint }} />)}</span>;
  const tiles = (shape: string, count: number) => (
    <div className="flex justify-center gap-2">
      {Array.from({ length: count }, (_, i) => <span key={i} className={`flex-1 ${shape}`} style={{ background: tint }} />)}
    </div>
  );

  if (template === "classic") {
    return (
      <div className="space-y-3 pb-4">
        <div className="border-b px-3 py-3 text-center uppercase tracking-widest" style={{ borderColor: tint }}>{name}</div>
        <div className="relative mx-3 h-32" style={{ background: tint }}>
          <div className="absolute inset-x-10 bottom-3 border bg-white py-3 text-center text-[10px] uppercase tracking-widest text-stone-900" style={{ borderColor: primary }}>New collection</div>
        </div>
        <div className="px-6">{tiles("aspect-[3/4] rounded-t-full", 4)}</div>
      </div>
    );
  }
  if (template === "soft") {
    return (
      <div className="space-y-3 p-3" style={{ background: `${primary}0a` }}>
        <div className="flex items-center justify-between rounded-full bg-white px-3 py-2 shadow">{name}{dots}</div>
        <div className="flex h-32 items-end justify-between rounded-3xl p-3" style={{ background: tint }}>
          <span className="mb-4 h-6 w-20 rounded-full" style={{ background: primary }} />
          <span className="h-28 w-24 rounded-b-2xl rounded-t-full border-4 border-white" style={{ background: tint }} />
        </div>
        <div className="px-2">{tiles("aspect-square rounded-full", 5)}</div>
      </div>
    );
  }
  return (
    <div className="space-y-3 pb-3">
      <div className="flex items-center gap-3 border-b border-stone-200 bg-white px-3 py-3 uppercase text-stone-900"><span className="truncate text-sm font-semibold tracking-wide">{shopName}</span><span className="flex-1" />{dots}</div>
      <div className="-mt-3 flex h-36 flex-col justify-end gap-2 p-3" style={{ background: primary }}>
        <span className="h-3 w-3/5 bg-white" /><span className="h-1.5 w-2/5 bg-white/70" /><span className="h-5 w-16 bg-white" />
      </div>
      <div className="grid h-24 grid-cols-4 grid-rows-2 gap-1 px-3">
        <span className="col-span-2 row-span-2" style={{ background: tint }} />
        {[0, 1, 2, 3].map((i) => <span key={i} style={{ background: tint }} />)}
      </div>
    </div>
  );
}
