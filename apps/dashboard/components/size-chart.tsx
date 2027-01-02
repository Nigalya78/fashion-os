"use client";

import { Button, controlClasses } from "@fashionos/ui";
import { useState } from "react";

const COLUMNS = ["bust", "waist", "hip", "length"] as const;
type Row = { id: number; size: string } & Record<(typeof COLUMNS)[number], string>;

export function SizeChartFields({ initial = [] }: { initial?: { size: string; bust?: number; waist?: number; hip?: number; length?: number }[] }) {
  const [rows, setRows] = useState<Row[]>(() =>
    initial.map((r, id) => ({ id, size: r.size, bust: String(r.bust ?? ""), waist: String(r.waist ?? ""), hip: String(r.hip ?? ""), length: String(r.length ?? "") })));
  const value = JSON.stringify(rows.map((r) => ({
    size: r.size,
    ...Object.fromEntries(COLUMNS.filter((c) => r[c] !== "").map((c) => [c, Number(r[c])])),
  })));
  const set = (id: number, key: keyof Row, next: string) => setRows(rows.map((r) => (r.id === id ? { ...r, [key]: next } : r)));
  const add = () => setRows([...rows, { id: Math.max(-1, ...rows.map((r) => r.id)) + 1, size: "", bust: "", waist: "", hip: "", length: "" }]);

  return (
    <div className="space-y-3">
      <input type="hidden" name="sizeChart" value={value} />
      {rows.length > 0 && (
        <div className="relative overflow-x-auto">
          <table className="w-full text-left text-sm [&_td]:pb-2 [&_td]:pr-2 [&_th]:pb-2">
            <thead className="text-xs uppercase tracking-wide text-stone-500">
              <tr><th>Size</th>{COLUMNS.map((c) => <th key={c}>{c} (in)</th>)}<th><span className="sr-only">Remove</span></th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><input aria-label="Size" required maxLength={30} value={r.size} onChange={(e) => set(r.id, "size", e.target.value)} className={`${controlClasses} !mt-0 !w-20`} /></td>
                  {COLUMNS.map((c) => (
                    <td key={c}><input aria-label={`${c} for ${r.size || "new size"}`} type="number" min={1} max={200} step={0.5} value={r[c]}
                      onChange={(e) => set(r.id, c, e.target.value)} className={`${controlClasses} !mt-0 !w-20`} /></td>
                  ))}
                  <td><button type="button" onClick={() => setRows(rows.filter((x) => x.id !== r.id))} className="py-1 text-sm text-red-700 hover:underline">Remove</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length < 20 && <Button type="button" variant="secondary" onClick={add}>Add a size</Button>}
    </div>
  );
}
