"use client";

import { PRICE_PATTERN } from "@fashionos/core/validation";
import { Button, controlClasses, Field } from "@fashionos/ui";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

const COMMON_SIZES = ["Free size", "XS", "S", "M", "L", "XL", "XXL", "3XL"];

interface Colour { name: string; hex: string }
type Edits = Partial<Record<"price" | "mrp" | "stock" | "sku", string>>;

const code = (text: string) => text.toUpperCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** Pick sizes and colours; every combination becomes a row with its own price, stock and SKU. */
export function VariantBuilder() {
  const [sizes, setSizes] = useState<string[]>([]);
  const [colours, setColours] = useState<Colour[]>([]);
  const [size, setSize] = useState("");
  const [colour, setColour] = useState<Colour>({ name: "", hex: "#9d174d" });
  const [all, setAll] = useState({ price: "", mrp: "", stock: "1", prefix: "" });
  const [edits, setEdits] = useState<Record<string, Edits>>({});
  const root = useRef<HTMLDivElement>(null);

  // Clearing the form does not clear React state by itself.
  useEffect(() => {
    const form = root.current?.closest("form");
    const clear = () => { setSizes([]); setColours([]); setAll({ price: "", mrp: "", stock: "1", prefix: "" }); setEdits({}); };
    form?.addEventListener("reset", clear);
    return () => form?.removeEventListener("reset", clear);
  }, []);

  const has = (list: string[], value: string) => list.some((v) => v.toLowerCase() === value.toLowerCase());
  const addSize = (value: string) => {
    const next = value.trim();
    if (next && !has(sizes, next)) setSizes([...sizes, next]);
    setSize("");
  };
  const addColour = () => {
    const name = colour.name.trim();
    if (name && !has(colours.map((c) => c.name), name)) setColours([...colours, { ...colour, name }]);
    setColour({ ...colour, name: "" });
  };
  // Enter adds the value instead of saving the product.
  const onEnter = (add: () => void) => (event: KeyboardEvent) => {
    if (event.key === "Enter") { event.preventDefault(); add(); }
  };

  const rows = (colours.length ? colours : [{ name: "", hex: "" }]).flatMap((c) =>
    (sizes.length ? sizes : [""]).map((s) => {
      const key = JSON.stringify([c.name, s]);
      const own = edits[key] ?? {};
      return {
        key, size: s, colour: c.name, colourHex: c.name ? c.hex : "",
        price: own.price ?? all.price,
        mrp: own.mrp ?? all.mrp,
        stock: own.stock ?? all.stock,
        sku: own.sku ?? [all.prefix.trim(), code(c.name), code(s)].filter(Boolean).join("-").slice(0, 60),
      };
    }),
  );
  const edit = (key: string, field: keyof Edits, value: string) => setEdits({ ...edits, [key]: { ...edits[key], [field]: value } });
  const chip = "inline-flex items-center gap-2 rounded-full border border-stone-300 bg-white px-3 py-1 text-sm";

  return (
    <div ref={root} className="space-y-5">
      <input type="hidden" name="variants" value={JSON.stringify(rows.map(({ key: _, ...row }) => row))} />

      <fieldset>
        <legend className="text-sm font-medium text-stone-700">Sizes</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {[...COMMON_SIZES, ...sizes.filter((s) => !COMMON_SIZES.includes(s))].map((s) => {
            const on = sizes.includes(s);
            return (
              <button key={s} type="button" aria-pressed={on} onClick={() => setSizes(on ? sizes.filter((x) => x !== s) : [...sizes, s])}
                className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${on ? "border-brand-600 bg-brand-50 text-brand-700" : "border-stone-300 bg-white text-stone-700 hover:border-stone-400"}`}>
                {s}
              </button>
            );
          })}
          <input aria-label="Another size" placeholder="Other, e.g. 38" maxLength={30} value={size}
            onChange={(e) => setSize(e.target.value)} onKeyDown={onEnter(() => addSize(size))} onBlur={() => addSize(size)}
            className={`${controlClasses} !mt-0 !w-36 !py-1.5`} />
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-medium text-stone-700">Colours</legend>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {colours.map((c) => (
            <span key={c.name} className={chip}>
              <span aria-hidden className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ background: c.hex }} />
              {c.name}
              <button type="button" aria-label={`Remove ${c.name}`} onClick={() => setColours(colours.filter((x) => x.name !== c.name))} className="text-stone-400 hover:text-red-700">×</button>
            </span>
          ))}
          <input type="color" aria-label="Colour swatch" value={colour.hex} onChange={(e) => setColour({ ...colour, hex: e.target.value })}
            className="h-9 w-11 cursor-pointer rounded-lg border border-stone-300 bg-white p-1" />
          <input aria-label="Colour name" placeholder="Colour name" maxLength={30} value={colour.name}
            onChange={(e) => setColour({ ...colour, name: e.target.value })} onKeyDown={onEnter(addColour)}
            className={`${controlClasses} !mt-0 !w-40 !py-1.5`} />
          <Button type="button" variant="secondary" onClick={addColour}>Add colour</Button>
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-4 rounded-lg bg-stone-50 p-4 lg:grid-cols-4">
        <Field label="Selling price (₹)" inputMode="decimal" value={all.price} onChange={(e) => setAll({ ...all, price: e.target.value })} />
        <Field label="MRP (₹)" inputMode="decimal" hint="Optional, shown crossed out" value={all.mrp} onChange={(e) => setAll({ ...all, mrp: e.target.value })} />
        <Field label="Stock of each" type="number" min={0} value={all.stock} onChange={(e) => setAll({ ...all, stock: e.target.value })} />
        <Field label="SKU prefix" placeholder="KRT-001" maxLength={30} hint="Your item code" value={all.prefix} onChange={(e) => setAll({ ...all, prefix: e.target.value })} />
      </div>

      <div className="overflow-x-auto rounded-lg border border-stone-200">
        <table className="w-full text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2">
          <thead className="bg-stone-50 text-xs uppercase tracking-wide text-stone-500">
            <tr><th>Variant</th><th>Price (₹)</th><th>MRP (₹)</th><th>Stock</th><th>SKU</th></tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {rows.map((row) => {
              const label = [row.colour, row.size].filter(Boolean).join(", ") || "Standard";
              const cell = (field: keyof Edits, width: string, extra: object) => (
                <td>
                  <input aria-label={`${field} for ${label}`} value={row[field]} onChange={(e) => edit(row.key, field, e.target.value)}
                    className={`${controlClasses} !mt-0 !py-1.5 ${width}`} {...extra} />
                </td>
              );
              return (
                <tr key={row.key}>
                  <td className="whitespace-nowrap font-medium">{label}</td>
                  {cell("price", "!w-24", { required: true, inputMode: "decimal", pattern: PRICE_PATTERN })}
                  {cell("mrp", "!w-24", { inputMode: "decimal", pattern: PRICE_PATTERN })}
                  {cell("stock", "!w-20", { required: true, type: "number", min: 0, max: 1_000_000, step: 1 })}
                  {cell("sku", "!w-44", { required: true, maxLength: 60 })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-stone-500">{rows.length} {rows.length === 1 ? "variant" : "variants"} will be saved.</p>
    </div>
  );
}
