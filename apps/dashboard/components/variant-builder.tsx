"use client";

import { PRICE_PATTERN } from "@fashionos/core/validation";
import { Button, controlClasses, Field, stackLabels } from "@fashionos/ui";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

const COMMON_SIZES = ["Free size", "XS", "S", "M", "L", "XL", "XXL", "3XL"];

// Common boutique colours, so the swatch matches the name without picking it by hand.
const SWATCHES: Record<string, string> = {
  black: "#111111", white: "#ffffff", "off white": "#f5f1e8", cream: "#f3e9d2", ivory: "#f8f4e3", beige: "#d9c7a5",
  grey: "#8a8a8a", gray: "#8a8a8a", silver: "#c0c0c0", gold: "#c9a227", brown: "#7b4a2e", coffee: "#4b3025",
  red: "#c62828", maroon: "#7f1d1d", wine: "#722f37", pink: "#ec6fa3", "rani pink": "#d6246e", peach: "#f4a988",
  coral: "#f26d5b", orange: "#ea7317", rust: "#b7471c", mustard: "#c99a06", yellow: "#f2c409", lime: "#8bbf2f",
  green: "#2e7d32", "bottle green": "#0b4f3a", olive: "#6b7a2a", mint: "#9fd8c0", teal: "#0f766e",
  "sky blue": "#76bde8", blue: "#1d4ed8", "navy blue": "#172554", navy: "#172554", "royal blue": "#1e3a8a",
  lavender: "#b9a0dc", purple: "#6b21a8", violet: "#7c3aed", magenta: "#b5179e",
};

/** The last listed colour word wins, so "Deep navy" is still navy. */
function swatchFor(name: string): string | undefined {
  const value = name.trim().toLowerCase();
  if (SWATCHES[value]) return SWATCHES[value];
  return SWATCHES[value.split(/\s+/).at(-1) ?? ""];
}

/** Offered as one-tap colours. */
const QUICK_COLOURS = ["Black", "White", "Red", "Maroon", "Pink", "Peach", "Orange", "Mustard", "Yellow", "Green", "Teal", "Blue", "Navy", "Purple", "Beige", "Grey"];

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** The common name closest to a colour from the picker. The seller can change it. */
function nameFor(hex: string) {
  const [r, g, b] = rgb(hex);
  const distance = (name: string) => {
    const [x, y, z] = rgb(SWATCHES[name.toLowerCase()]!);
    return (r! - x!) ** 2 + (g! - y!) ** 2 + (b! - z!) ** 2;
  };
  return QUICK_COLOURS.reduce((best, name) => (distance(name) < distance(best) ? name : best));
}

interface Colour { name: string; hex: string }
type Edits = { price?: string; mrp?: string; stock?: string; sku?: string; off?: boolean };

const has = (list: string[], value: string) => list.some((v) => v.toLowerCase() === value.toLowerCase());
const chip = "inline-flex items-center gap-2 rounded-full border border-stone-300 bg-white px-3 py-1 text-sm";
const input = `${controlClasses} !mt-0 !py-1.5`;
const pick = (on: boolean) =>
  `rounded-lg border px-3 py-1.5 text-sm font-medium ${on ? "border-brand-600 bg-brand-50 text-brand-700" : "border-stone-300 bg-white text-stone-700 hover:border-stone-400"}`;

// Enter adds the value instead of saving the product.
const onEnter = (add: () => void) => (event: KeyboardEvent) => {
  if (event.key === "Enter") { event.preventDefault(); add(); }
};

/** An on/off switch with its question beside it. */
function Switch({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onChange} className="flex w-full items-center gap-3 text-left">
      <span aria-hidden className={`flex h-6 w-11 flex-none items-center rounded-full p-0.5 transition-colors ${on ? "bg-brand-600" : "bg-stone-300"}`}>
        <span className={`h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : ""}`} />
      </span>
      <span><span className="block text-sm font-semibold text-stone-800">{label}</span><span className="block text-xs text-stone-500">{hint}</span></span>
    </button>
  );
}

/**
 * Sizes and variants are separate switches: a size is the same dress, a variant looks
 * different. Every combination gets a row for its stock and, where it differs, its price.
 */
export function VariantBuilder({ types: initial = [], optionName: savedName = "", onValues }: {
  types?: ("size" | "colour" | "extra")[]; optionName?: string;
  /** The variant names chosen so far, for ticking photos. */
  onValues?: (values: string[]) => void;
}) {
  const [types, setTypes] = useState<string[]>(initial);
  const [sizes, setSizes] = useState<string[]>([]);
  const [colours, setColours] = useState<Colour[]>([]);
  const [extras, setExtras] = useState<string[]>([]);
  const [optionName, setOptionName] = useState(savedName);
  const [size, setSize] = useState("");
  const [colour, setColour] = useState<Colour>({ name: "", hex: "#9d174d" });
  const [extra, setExtra] = useState("");
  const [all, setAll] = useState({ price: "", mrp: "", stock: "1" });
  const [edits, setEdits] = useState<Record<string, Edits>>({});
  const [codes, setCodes] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  // Clearing the form does not clear React state by itself.
  useEffect(() => {
    const form = root.current?.closest("form");
    const clear = () => { setSizes([]); setColours([]); setExtras([]); setAll({ price: "", mrp: "", stock: "1" }); setEdits({}); };
    form?.addEventListener("reset", clear);
    return () => form?.removeEventListener("reset", clear);
  }, []);

  const hasSizes = types.includes("size");
  const hasVariants = types.includes("colour") || types.includes("extra");
  const on = (type: string) => types.includes(type);
  const add = (value: string, list: string[], set: (next: string[]) => void, clear: () => void) => {
    const next = value.trim();
    if (next && !has(list, next)) set([...list, next]);
    clear();
  };
  const addSize = () => add(size, sizes, setSizes, () => setSize(""));
  const addExtra = () => add(extra, extras, setExtras, () => setExtra(""));
  const addColour = (next: Colour = colour) => {
    const name = next.name.trim();
    if (name && !has(colours.map((c) => c.name), name)) setColours([...colours, { ...next, name }]);
    // A product with only the other kind of choice has colours switched off until one is added.
    if (name && !on("colour")) setTypes([...types, "colour"]);
    setColour({ ...next, name: "" });
  };

  const none = [""];
  const colourList = on("colour") && colours.length ? colours : [{ name: "", hex: "" }];
  const sizeList = on("size") && sizes.length ? sizes : none;
  const extraList = on("extra") && extras.length ? extras : none;
  // With one combination there are no rows on screen, so only the boxes above count.
  const single = colourList.length * sizeList.length * extraList.length === 1;
  const rows = colourList.flatMap((c) =>
    sizeList.flatMap((s) =>
      extraList.map((e) => {
        const key = JSON.stringify([c.name, s, e]);
        const own: Edits = single ? {} : edits[key] ?? {};
        return {
          key, on: !own.off, colour: c.name, colourHex: c.name ? c.hex : "", size: s, extra: e,
          price: own.price ?? all.price, mrp: own.mrp ?? all.mrp, stock: own.stock ?? all.stock, sku: own.sku ?? "",
        };
      })));
  const edit = (key: string, change: Edits) => setEdits({ ...edits, [key]: { ...edits[key], ...change } });
  const chosen = rows.filter((r) => r.on);
  const several = !single;
  const values = [...(on("colour") ? colours.map((c) => c.name) : []), ...(on("extra") ? extras : [])];
  const list = values.join("\n");
  useEffect(() => onValues?.(list ? list.split("\n") : []), [list]); // eslint-disable-line react-hooks/exhaustive-deps
  const missing = types.filter((t) => (t === "size" ? !sizes.length : t === "colour" ? !colours.length : !extras.length));

  return (
    <div ref={root} className="space-y-6">
      <input type="hidden" name="variants" value={JSON.stringify(chosen.map(({ key: _, on: __, ...row }) => row))} />
      <input type="hidden" name="optionName" value={on("extra") ? optionName.trim() || "Type" : savedName} />

      <Switch label="This product comes in sizes" hint="Turn off for dupattas, sarees and other one-size items." on={hasSizes}
        onChange={() => setTypes(hasSizes ? types.filter((t) => t !== "size") : [...types, "size"])} />
      {hasSizes && (
        <fieldset className="pl-14">
          <legend className="sr-only">Sizes</legend>
          <div className="flex flex-wrap gap-2">
            {[...COMMON_SIZES, ...sizes.filter((s) => !COMMON_SIZES.includes(s))].map((s) => (
              <button key={s} type="button" aria-pressed={sizes.includes(s)}
                onClick={() => setSizes(sizes.includes(s) ? sizes.filter((x) => x !== s) : [...sizes, s])} className={pick(sizes.includes(s))}>{s}</button>
            ))}
            <input aria-label="Another size" placeholder="Other, e.g. 38" maxLength={30} value={size}
              onChange={(e) => setSize(e.target.value)} onKeyDown={onEnter(addSize)} onBlur={addSize} className={`${input} !w-36`} />
          </div>
        </fieldset>
      )}

      <Switch label="This product has variants" hint="The same item in different colours or designs." on={hasVariants}
        onChange={() => setTypes(hasVariants ? types.filter((t) => t === "size") : [...types, "colour"])} />
      {hasVariants && (
        <div className="space-y-4 pl-14">
          <fieldset>
            <legend className="text-sm font-medium text-stone-700">Colours</legend>
            {colours.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {colours.map((c) => (
                  <span key={c.name} className={`${chip} !border-brand-600`}>
                    <span aria-hidden className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ background: c.hex }} />
                    {c.name}
                    <button type="button" aria-label={`Remove ${c.name}`} onClick={() => setColours(colours.filter((x) => x.name !== c.name))} className="text-stone-400 hover:text-red-700">×</button>
                  </span>
                ))}
              </div>
            )}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {QUICK_COLOURS.filter((name) => !has(colours.map((c) => c.name), name)).map((name) => (
                <button key={name} type="button" title={name} aria-label={`Add ${name}`} onClick={() => addColour({ name, hex: SWATCHES[name.toLowerCase()]! })}
                  className="h-8 w-8 rounded-full border border-black/15 shadow-sm hover:scale-110" style={{ background: SWATCHES[name.toLowerCase()] }} />
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input type="color" aria-label="Pick any colour" value={colour.hex}
                onChange={(e) => setColour({ hex: e.target.value, name: nameFor(e.target.value) })}
                className="h-9 w-11 cursor-pointer rounded-lg border border-stone-300 bg-white p-1" />
              <input aria-label="Colour name" placeholder="Or type a colour name" maxLength={30} value={colour.name}
                onChange={(e) => setColour({ name: e.target.value, hex: swatchFor(e.target.value) ?? colour.hex })}
                onKeyDown={onEnter(() => addColour())} className={`${input} !w-52`} />
              <Button type="button" variant="secondary" onClick={() => addColour()}>Add colour</Button>
            </div>
          </fieldset>
          {on("extra") ? (
            <fieldset>
              <legend className="text-sm font-medium text-stone-700">Another kind of choice</legend>
              <button type="button" className="float-right text-sm text-red-700 hover:underline"
                onClick={() => { setExtras([]); setExtra(""); setOptionName(savedName); setTypes([...new Set([...types.filter((t) => t !== "extra"), "colour"])]); }}>
                Remove
              </button>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input aria-label="Name of the choice" placeholder="Name it, e.g. Blouse" maxLength={20} value={optionName}
                  onChange={(e) => setOptionName(e.target.value)} onKeyDown={onEnter(() => {})} className={`${input} !w-48`} />
                {extras.map((value) => (
                  <span key={value} className={chip}>
                    {value}
                    <button type="button" aria-label={`Remove ${value}`} onClick={() => setExtras(extras.filter((x) => x !== value))} className="text-stone-400 hover:text-red-700">×</button>
                  </span>
                ))}
                <input aria-label="A choice" placeholder="Add a choice, press Enter" maxLength={30} value={extra}
                  onChange={(e) => setExtra(e.target.value)} onKeyDown={onEnter(addExtra)} onBlur={addExtra} className={`${input} !w-56`} />
              </div>
            </fieldset>
          ) : (
            <Button type="button" variant="ghost" onClick={() => setTypes([...types, "extra"])}>+ Another kind of choice, such as blouse or material</Button>
          )}
        </div>
      )}
      {missing.filter((t) => !(t === "colour" && on("extra") && extras.length)).length > 0 && (
        <p className="text-sm text-amber-800">Add at least one size or colour for what you switched on.</p>
      )}

      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-stone-800">Price and stock</h3>
        <div className="grid grid-cols-3 gap-3 rounded-lg bg-stone-50 p-4">
          <Field label="Price (₹)" inputMode="decimal" required={!several} pattern={PRICE_PATTERN} value={all.price} onChange={(e) => setAll({ ...all, price: e.target.value })} />
          <Field label="MRP (₹)" inputMode="decimal" placeholder="Optional" pattern={PRICE_PATTERN} value={all.mrp} onChange={(e) => setAll({ ...all, mrp: e.target.value })} />
          <Field label={several ? "Stock of each" : "Stock"} type="number" min={0} value={all.stock} onChange={(e) => setAll({ ...all, stock: e.target.value })} />
        </div>
        {several && (
          <>
            <p className="text-sm text-stone-600">
              {chosen.length} of {rows.length} will be sold. Change any price that differs, and untick what you do not have.
            </p>
            <div className="relative overflow-x-auto rounded-lg border border-stone-200">
              <table style={stackLabels(["Sell", "", "Price (₹)", "MRP (₹)", "Stock", ...(codes ? ["Item code"] : [])])} className="stack-table stack-compact w-full text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2">
                <thead className="bg-stone-50 text-xs uppercase tracking-wide text-stone-500">
                  <tr><th>Sell</th><th>{hasVariants ? (hasSizes ? "Variant and size" : "Variant") : "Size"}</th><th>Price (₹)</th><th>MRP (₹)</th><th>Stock</th>{codes && <th>Item code</th>}</tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {rows.map((row) => {
                    const label = [row.colour, row.size, row.extra].filter(Boolean).join(", ");
                    const cell = (field: "price" | "mrp" | "stock" | "sku", width: string, extra: object) => (
                      <td>
                        <input aria-label={`${field} for ${label}`} value={row[field]} disabled={!row.on}
                          onChange={(e) => edit(row.key, { [field]: e.target.value })} className={`${input} disabled:opacity-40 ${width}`} {...extra} />
                      </td>
                    );
                    return (
                      <tr key={row.key} className={row.on ? "" : "bg-stone-50 text-stone-400"}>
                        <td><input type="checkbox" aria-label={`Sell ${label}`} checked={row.on} onChange={(e) => edit(row.key, { off: !e.target.checked })} className="h-4 w-4 accent-brand-600" /></td>
                        <td className="whitespace-nowrap font-medium">{label}</td>
                        {cell("price", "!w-24", { required: row.on, inputMode: "decimal", pattern: PRICE_PATTERN })}
                        {cell("mrp", "!w-24", { inputMode: "decimal", pattern: PRICE_PATTERN })}
                        {cell("stock", "!w-20", { required: row.on, type: "number", min: 0, max: 1_000_000, step: 1 })}
                        {codes && cell("sku", "!w-40", { maxLength: 60, placeholder: "Automatic" })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Button type="button" variant="ghost" onClick={() => setCodes(!codes)}>{codes ? "Hide item codes" : "Use my own item codes (optional)"}</Button>
          </>
        )}
      </div>
    </div>
  );
}
