"use client";

import { PRICE_PATTERN } from "@fashionos/core/validation";
import { Button, controlClasses, stackLabels } from "@fashionos/ui";
import { useConfirm } from "@fashionos/ui/confirm";
import { useState, useTransition, type FormEvent } from "react";
import { deleteVariantAction, saveVariantsAction } from "@/app/catalogue-actions";

interface Variant {
  id: string; sku: string; size: string; colour: string; colourHex: string; extra: string;
  pricePaise: number; mrpPaise: number | null; stock: number; isActive: boolean;
}

const toRow = (v: Variant) => ({
  id: v.id, sku: v.sku, size: v.size, colour: v.colour, colourHex: v.colourHex, extra: v.extra, isActive: v.isActive,
  price: String(v.pricePaise / 100), mrp: v.mrpPaise ? String(v.mrpPaise / 100) : "", stock: String(v.stock),
  previousStock: String(v.stock),
});

type Row = ReturnType<typeof toRow>;

/** "10.00" typed and "10" saved are the same amount. */
const same = (a: string, b: string) => a === b || (a.trim() !== "" && b.trim() !== "" && Number(a) === Number(b));

/** Fresh rows from the server, keeping what has been typed and not saved. */
function merge(fresh: Row[], typed: Row[], before: Row[]): Row[] {
  return fresh.map((row) => {
    const mine = typed.find((r) => r.id === row.id);
    const old = before.find((r) => r.id === row.id);
    if (!mine || !old) return row;
    return {
      ...row,
      price: same(mine.price, old.price) ? row.price : mine.price,
      mrp: same(mine.mrp, old.mrp) ? row.mrp : mine.mrp,
      // A blank code asks for a new one: keep it blank until the save has made one.
      sku: mine.sku !== old.sku && (mine.sku || row.sku === old.sku) ? mine.sku : row.sku,
      isActive: mine.isActive !== old.isActive ? mine.isActive : row.isActive,
      // Stock that changed on the server (a sale) wins, so it is never overwritten unseen.
      stock: !same(mine.stock, old.stock) && row.stock === old.stock ? mine.stock : row.stock,
    };
  });
}

/** Every size and colour in one table with one Save. */
export function VariantTable({ storeSlug, productId, variants, optionName }: {
  storeSlug: string; productId: string; variants: Variant[]; optionName: string;
}) {
  const [rows, setRows] = useState(() => variants.map(toRow));
  const [codes, setCodes] = useState(false);
  const [seen, setSeen] = useState(variants);
  if (seen !== variants) {
    setSeen(variants);
    setRows(merge(variants.map(toRow), rows, seen.map(toRow)));
  }
  const [message, setMessage] = useState<{ error?: string; saved?: boolean }>({});
  const [busy, start] = useTransition();
  const { ask, dialog } = useConfirm();
  const set = (id: string, change: object) => {
    setMessage({});
    setRows(rows.map((r) => (r.id === id ? { ...r, ...change } : r)));
  };

  function save(event: FormEvent) {
    event.preventDefault();
    start(async () => setMessage(await saveVariantsAction(storeSlug, productId, rows)));
  }
  async function remove(id: string) {
    if (!(await ask({ text: "Remove this combination for good? To only hide it, untick Sell instead.", yes: "Remove", danger: true }))) return;
    start(async () => {
      const result = await deleteVariantAction(storeSlug, productId, id);
      setMessage(result.error ? result : {});
      if (!result.error) setRows((now) => now.filter((r) => r.id !== id));
    });
  }

  const used = {
    colour: rows.some((r) => r.colour), size: rows.some((r) => r.size), extra: rows.some((r) => r.extra),
  };
  const cell = `${controlClasses} !mt-0 !py-1.5`;
  return (
    <form onSubmit={save}>
      {dialog}
      <div className="relative overflow-x-auto">
        <table style={stackLabels(["Sell", ...(used.colour ? ["Colour"] : []), ...(used.size ? ["Size"] : []), ...(used.extra ? [optionName || "Type"] : []), "Price (₹)", "MRP (₹)", "Stock", ...(codes ? ["Item code"] : []), ""])}
          className="stack-table stack-compact w-full text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2">
          <thead className="bg-stone-50 text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th>Sell</th>{used.colour && <th>Colour</th>}{used.size && <th>Size</th>}{used.extra && <th>{optionName || "Type"}</th>}
              <th>Price (₹)</th><th>MRP (₹)</th><th>Stock</th>{codes && <th>Item code</th>}<th><span className="sr-only">Remove</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {rows.map((r) => {
              const label = [r.colour, r.size, r.extra].filter(Boolean).join(", ") || "Standard";
              const field = (name: "price" | "mrp" | "stock" | "sku", width: string, extra: object) => (
                <td><input aria-label={`${name} for ${label}`} value={r[name]} onChange={(e) => set(r.id, { [name]: e.target.value })} className={`${cell} ${width}`} {...extra} /></td>
              );
              return (
                <tr key={r.id} className={r.isActive ? "" : "bg-stone-50 opacity-60"}>
                  <td><input type="checkbox" aria-label={`Sell ${label}`} checked={r.isActive} onChange={(e) => set(r.id, { isActive: e.target.checked })} className="h-4 w-4 accent-brand-600" /></td>
                  {used.colour && (
                    <td className="whitespace-nowrap font-medium">
                      <span className="inline-flex items-center gap-2">
                        {r.colourHex && <span aria-hidden className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ background: r.colourHex }} />}
                        {r.colour}
                      </span>
                    </td>
                  )}
                  {used.size && <td className="whitespace-nowrap font-medium">{r.size}</td>}
                  {used.extra && <td className="whitespace-nowrap font-medium">{r.extra}</td>}
                  {field("price", "!w-24", { required: true, inputMode: "decimal", pattern: PRICE_PATTERN })}
                  {field("mrp", "!w-24", { inputMode: "decimal", pattern: PRICE_PATTERN })}
                  {field("stock", "!w-20", { required: true, type: "number", min: 0, max: 1_000_000, step: 1 })}
                  {codes && field("sku", "!w-40", { maxLength: 60, placeholder: "Automatic" })}
                  <td>{rows.length > 1 && <button type="button" disabled={busy} onClick={() => remove(r.id)} className="py-1 text-sm text-red-700 hover:underline">Remove</button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-stone-100 px-5 py-4">
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save prices and stock"}</Button>
        <Button type="button" variant="ghost" onClick={() => setCodes(!codes)}>{codes ? "Hide item codes" : "Show item codes"}</Button>
        {message.error && <p role="alert" className="text-sm text-red-700">{message.error}</p>}
        {message.saved && <p role="status" className="text-sm font-medium text-emerald-700">Saved.</p>}
      </div>
    </form>
  );
}
