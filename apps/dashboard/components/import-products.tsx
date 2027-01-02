"use client";

import type { ImportCheck } from "@fashionos/core";
import { Button, buttonClasses, Card, controlClasses } from "@fashionos/ui";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { checkImportAction, importProductsAction } from "@/app/catalogue-actions";
import { at } from "@/lib/base-path";

const SHOWN = 8;
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A file or pasted cells, then what they would add, then one button. */
export function ImportProducts({ storeSlug }: { storeSlug: string }) {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [check, setCheck] = useState<ImportCheck>();
  const [error, setError] = useState("");
  const [added, setAdded] = useState<number>();
  const [onSale, setOnSale] = useState(true);
  const [busy, start] = useTransition();
  const result = useRef<HTMLDivElement>(null);

  const change = (value: string, name = "") => { setText(value); setFileName(name); setCheck(undefined); setError(""); };
  const look = (value: string) => start(async () => {
    setError("");
    setCheck(undefined);
    const answer = await checkImportAction(storeSlug, value).catch(() => ({ error: "Could not read that. Try again.", check: undefined }));
    if (!answer.check) return setError(answer.error ?? "Could not read that. Try again.");
    setCheck(answer.check);
    requestAnimationFrame(() => result.current?.focus());
  });
  const choose = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 4_000_000) { change(""); return setError("That file is too large. Split it into smaller ones."); }
    const value = await file.text();
    change(value, file.name);
    look(value);
  };
  const add = () => start(async () => {
    const answer = await importProductsAction(storeSlug, text, onSale).catch(() => ({ error: "Could not add them. Nothing was saved. Try again.", added: undefined }));
    if (answer.added === undefined) return setError(answer.error ?? "Could not add them. Nothing was saved. Try again.");
    setAdded(answer.added);
  });

  if (added !== undefined) {
    return (
      <Card title={`${count(added, "product")} added`}>
        <p role="status" className="text-sm text-stone-600">{onSale ? "They are in your shop now." : "They are saved as drafts, so shoppers cannot see them yet."} Open each one to add its photos.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={`/${storeSlug}/products`} className={buttonClasses()}>See products</Link>
          <Button type="button" variant="secondary" onClick={() => { change(""); setAdded(undefined); }}>Add more</Button>
        </div>
      </Card>
    );
  }

  const ready = check && !check.errors.length && check.products.length > 0;
  return (
    <div className="space-y-6">
      <Card title="1. Your list" description="One line for each size or colour. Lines with the same name become one product.">
        <p className="mb-4 text-sm text-stone-600">
          The first line names the columns. Name, Price and Stock are needed; the rest can be left out.{" "}
          <a href={at(`/${storeSlug}/products/import/example`)} download className="font-semibold text-brand-700 underline">Download an example to fill in</a>
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="flex min-h-32 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-stone-300 p-4 text-center text-sm hover:border-brand-600 focus-within:border-brand-600">
            <span className="max-w-full break-words font-semibold text-brand-700">{fileName || "Choose a file"}</span>
            <span className="mt-1 text-stone-500">{fileName ? "Press to choose another" : "From Excel, save it as “CSV UTF-8”"}</span>
            <input type="file" accept=".csv,.tsv,.txt,text/csv" disabled={busy} className="sr-only"
              onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          <label className="text-sm font-medium text-stone-700">Or copy the cells in Excel and paste them here
            <textarea value={fileName ? "" : text} rows={5} disabled={busy} spellCheck={false} wrap="off" onChange={(e) => change(e.target.value)} className={`${controlClasses} font-mono text-xs`} />
          </label>
        </div>
        {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {!check && <Button type="button" className="mt-4" disabled={busy || !text.trim()} onClick={() => look(text)}>{busy ? "Checking…" : "Check my list"}</Button>}
      </Card>

      {check && (
        <div ref={result} tabIndex={-1} className="outline-none">
          <Card title="2. What will be added">
            {check.errors.length > 0 ? (
              <div role="alert">
                <p className="text-sm font-semibold text-red-700">Correct these in your list, then choose or paste it again. Nothing has been added.</p>
                <ul className="mt-3 divide-y divide-stone-100 text-sm">
                  {check.errors.map((e, i) => <li key={i} className="flex gap-3 py-2"><span className="w-16 flex-none font-semibold">{e.line ? `Line ${e.line}` : "Plan"}</span><span className="min-w-0 break-words">{e.message}</span></li>)}
                </ul>
              </div>
            ) : (
              <>
                <p role="status" className="font-semibold">{check.products.length ? count(check.products.length, "new product") : "Nothing new to add"}</p>
                <ul className="mt-2 divide-y divide-stone-100 text-sm">
                  {check.products.slice(0, SHOWN).map((p, i) => (
                    <li key={i} className="flex flex-wrap justify-between gap-x-4 py-2"><span className="min-w-0 break-words font-medium">{p.title}</span><span className="text-stone-500">{[p.category, p.options > 1 && `${p.options} sizes and colours`].filter(Boolean).join(" · ")}</span></li>
                  ))}
                </ul>
                {check.products.length > SHOWN && <p className="mt-2 text-sm text-stone-500">and {check.products.length - SHOWN} more</p>}
                {check.newCategories.length > 0 && <p className="mt-3 break-words text-sm text-stone-600">New categories: {check.newCategories.join(", ")}</p>}
                {check.skipped.length > 0 && <p className="mt-3 break-words text-sm text-stone-600">{count(check.skipped.length, "product")} already in your shop, left as {check.skipped.length === 1 ? "it is" : "they are"}.</p>}
                {ready && (
                  <div className="mt-5 space-y-4 border-t border-stone-100 pt-4">
                    <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={onSale} onChange={(e) => setOnSale(e.target.checked)} className="h-5 w-5 accent-brand-600" /> Show them in my shop straight away</label>
                    <Button type="button" disabled={busy} onClick={add}>{busy ? "Adding…" : `Add ${count(check.products.length, "product")}`}</Button>
                  </div>
                )}
              </>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
