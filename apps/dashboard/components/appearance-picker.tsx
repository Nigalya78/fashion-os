"use client";

import { palettes, styles, type PaletteId, type StyleId, type Theme } from "@fashionos/themes";
import { Button, Card } from "@fashionos/ui";
import { useState } from "react";

const option = "flex cursor-pointer gap-3 rounded-lg border p-3 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50 border-stone-200";

export function AppearancePicker({ action, shopName, theme }: {
  action: (form: FormData) => Promise<void>; shopName: string; theme: Theme;
}) {
  const current = palettes.find((p) => p.primaryColor === theme.primaryColor);
  const [paletteId, setPalette] = useState<PaletteId | undefined>(current?.id);
  const [styleId, setStyle] = useState<StyleId>(theme.style);
  const colours = palettes.find((p) => p.id === paletteId) ?? theme;
  const style = styles.find((s) => s.id === styleId)!;
  const radius = Math.min(style.radius, 24);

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
          </fieldset>
        </Card>
        <Card title="Design style">
          <fieldset className="space-y-2">
            <legend className="sr-only">Design style</legend>
            {styles.map((s) => (
              <label key={s.id} className={`${option} items-start`}>
                <input type="radio" name="style" value={s.id} required checked={s.id === styleId}
                  onChange={() => setStyle(s.id)} className="mt-1 accent-brand-600" />
                <span>
                  <span className="block text-sm font-semibold">{s.name}</span>
                  <span className="block text-sm text-stone-500">{s.description}</span>
                </span>
              </label>
            ))}
          </fieldset>
        </Card>
        <Button type="submit">Save appearance</Button>
      </form>

      <figure className="lg:sticky lg:top-6">
        <div aria-hidden className="overflow-hidden rounded-xl border border-stone-200 shadow-sm"
          style={{ background: colours.backgroundColor, color: colours.textColor, fontFamily: style.font }}>
          <div className={`px-4 py-3 font-semibold ${style.header === "centred" ? "border-b-4 border-double text-center" : style.header === "plain" ? "border-b border-stone-200 bg-white" : ""}`}
            style={style.header === "tinted" ? { background: `${colours.primaryColor}1f`, color: colours.primaryColor }
              : { color: colours.primaryColor, borderColor: colours.primaryColor }}>
            {shopName}
          </div>
          <div className="grid grid-cols-2 gap-3 p-4">
            {["Silk saree", "Cotton kurti"].map((name) => (
              <div key={name}>
                <div className="aspect-[3/4]" style={{ background: `${colours.primaryColor}1f`, borderRadius: Math.min(radius, 16) }} />
                <p className="mt-2 text-xs font-medium">{name}</p>
              </div>
            ))}
            <div className="col-span-2 py-2.5 text-center text-sm font-semibold text-white"
              style={{ background: colours.primaryColor, borderRadius: radius }}>
              Add to cart
            </div>
          </div>
        </div>
        <figcaption className="mt-2 text-center text-xs text-stone-500">Preview</figcaption>
      </figure>
    </div>
  );
}
