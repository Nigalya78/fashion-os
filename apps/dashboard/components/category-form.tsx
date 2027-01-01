"use client";

import { Button, Field, TextArea } from "@fashionos/ui";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import { createCategoryAction, removeCategoryImageAction, updateCategoryAction, uploadCategoryImageAction } from "@/app/catalogue-actions";
import { Picker, send } from "./photos";

export interface Choice { id: string; title: string; code: string; photo: string; categoryId: string | null; categoryName: string }
export interface EditedCategory { id: string; name: string; description: string; isVisible: boolean; image: string }

/** Everything about a category in one place, for a new one and for changing one. */
function CategoryForm({ storeSlug, category, products, onDone }: {
  storeSlug: string; category?: EditedCategory; products: Choice[]; onDone: (text: string) => void;
}) {
  const inside = products.filter((p) => category && p.categoryId === category.id).map((p) => p.id);
  const [ticked, setTicked] = useState(inside);
  const [filter, setFilter] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState(category?.image ?? "");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const wanted = filter.trim().toLowerCase();
  const shown = products.filter((p) => !wanted || `${p.title} ${p.code}`.toLowerCase().includes(wanted));

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    for (const id of ticked) if (!inside.includes(id)) form.append("add", id);
    for (const id of inside) if (!ticked.includes(id)) form.append("remove", id);
    start(async () => {
      setError("");
      try {
        const result: { error?: string; id?: string } = category ? await updateCategoryAction(storeSlug, category.id, form) : await createCategoryAction(storeSlug, form);
        if (result.error) return setError(result.error);
        const id = category?.id ?? result.id!;
        const picture = file ? await send([file], (data) => uploadCategoryImageAction(storeSlug, id, data))
          : category?.image && !preview ? await removeCategoryImageAction(storeSlug, id) : undefined;
        // The category itself is safe by now, so the form closes either way.
        onDone(picture?.error ? `Category saved, but not its picture. ${picture.error}` : category ? "Category saved" : form.get("isVisible") ? "Category added. It is in your shop now." : "Category added. It stays hidden until you choose to show it.");
      } catch {
        setError("Something went wrong. Check your connection and try again.");
      }
    });
  }

  return (
    <form onSubmit={save} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-[9rem_1fr]">
        <div className="space-y-2">
          <p className="text-sm font-medium text-stone-700">Picture</p>
          {preview
            ? <img src={preview} alt="The picture of this category" className="aspect-[4/5] w-28 rounded-lg object-cover sm:w-full" />
            : <div className="flex aspect-[4/5] w-28 items-center justify-center rounded-lg border border-dashed border-stone-300 bg-stone-50 p-3 text-center text-xs text-stone-500 sm:w-full">Shoppers see a drawing until you add one</div>}
          <div className="flex flex-wrap gap-1">
            <Picker label={preview ? "Change" : "Add picture"} busy={busy} onPick={([picked]) => picked && setFile(picked)} />
            {preview && <Button type="button" variant="ghost" disabled={busy} onClick={() => { setFile(null); setPreview(""); }}>Remove</Button>}
          </div>
        </div>
        <div className="min-w-0 space-y-4">
          <Field label="Category name" name="name" required minLength={2} maxLength={60} placeholder="Sarees" defaultValue={category?.name} />
          <TextArea label="Description (optional)" name="description" rows={2} maxLength={300} defaultValue={category?.description} />
          <label className="flex items-center gap-2 text-sm font-medium text-stone-700">
            <input type="checkbox" name="isVisible" defaultChecked={category?.isVisible ?? true} className="h-4 w-4 accent-brand-600" />
            Show this category in my shop
          </label>
        </div>
      </div>
      <fieldset className="min-w-0 space-y-2">
        <legend className="text-sm font-medium text-stone-700">Products in this category <span className="font-normal text-stone-500">({ticked.length} chosen)</span></legend>
        {products.length === 0 ? <p className="text-sm text-stone-500">You have no products yet. You can also choose the category while adding a product.</p> : (
          <div className="overflow-hidden rounded-lg border border-stone-200">
            {products.length > 6 && (
              <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                aria-label="Find a product" placeholder="Find by name or code" className="w-full border-b border-stone-200 px-3 py-2.5 text-sm outline-none focus:bg-brand-50" />
            )}
            <ul className="max-h-64 divide-y divide-stone-100 overflow-y-auto">
              {shown.map((p) => (
                <li key={p.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-stone-50">
                    <input type="checkbox" checked={ticked.includes(p.id)} onChange={(e) => setTicked(e.target.checked ? [...ticked, p.id] : ticked.filter((id) => id !== p.id))} className="h-4 w-4 flex-none accent-brand-600" />
                    {p.photo ? <img src={p.photo} alt="" loading="lazy" className="h-10 w-8 flex-none rounded object-cover" /> : <span aria-hidden className="h-10 w-8 flex-none rounded bg-stone-100" />}
                    <span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.title}</span>
                      <span className="block truncate text-xs text-stone-500">{[p.code, p.categoryId && p.categoryId !== category?.id ? `now in ${p.categoryName}, will move here` : ""].filter(Boolean).join(" · ")}</span></span>
                  </label>
                </li>
              ))}
              {shown.length === 0 && <li className="px-3 py-3 text-sm text-stone-500">No product matches</li>}
            </ul>
          </div>
        )}
      </fieldset>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : category ? "Save changes" : "Add category"}</Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={() => onDone("")}>Cancel</Button>
      </div>
    </form>
  );
}

/** A button that opens the form in its place and closes it once saved. */
export function CategoryEditor({ storeSlug, category, products, startOpen = false }: {
  storeSlug: string; category?: EditedCategory; products: Choice[]; startOpen?: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  const [said, setSaid] = useState("");
  const form = <CategoryForm storeSlug={storeSlug} category={category} products={products} onDone={(text) => { setSaid(text); setOpen(false); }} />;
  // In the list the button sits beside the others, and the form and message take the row below.
  return (
    <>
      {said && !open && <p role="status" className={`order-last w-full rounded-lg px-3 py-2 text-sm font-medium ${said.includes("but not") ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-900"}`}>{said}</p>}
      {open && (category ? <div className="order-last w-full rounded-lg border border-stone-200 p-4">{form}</div> : (
        <section aria-label="New category" className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 font-semibold">New category</h2>
          {form}
        </section>
      ))}
      {!open && <Button type="button" variant={category ? "ghost" : "primary"} onClick={() => { setSaid(""); setOpen(true); }}>{category ? "Edit" : "+ New category"}</Button>}
    </>
  );
}
