"use client";

import { Button, Card } from "@fashionos/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import { createProductAction, uploadProductImageAction } from "@/app/catalogue-actions";
import { Picker, PhotoVariants, send } from "./photos";
import { ProductFields } from "./product-fields";
import { VariantBuilder } from "./variant-builder";

/** The whole product on one screen: details, photos, variants. One button saves it all. */
export function NewProductForm({ storeSlug, categories, maxPhotos }: {
  storeSlug: string; categories: { id: string; name: string }[]; maxPhotos: number;
}) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [values, setValues] = useState<string[]>([]);
  const [tags, setTags] = useState<Map<File, string[]>>(new Map());
  const tagged = (file: File) => (tags.get(file) ?? []).filter((v) => values.includes(v));
  const [previews, setPreviews] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError("");
    start(async () => {
      // Caught, so a failure keeps everything typed on screen.
      const result = await createProductAction(storeSlug, data).catch(() => ({ id: undefined, error: undefined }));
      if (!result.id) return setError(result.error ?? "Could not save. Try again.");
      const id = result.id;
      const problem = await send(files, (form) => uploadProductImageAction(storeSlug, id, form), tagged).catch(() => ({ error: "upload" }));
      router.push(`/${storeSlug}/products/${id}?${problem?.error ? "photoFailed=1" : "created=1"}`);
    });
  }

  const photos = (
    <Card title="Photos" description={`Up to ${maxPhotos}. The first is shown in your shop's listings. ${values.length > 1
      ? "Under each photo, tap the variants it shows."
      : "If you add two or more colours below, you can then say which photo shows which."}`}>
      <div className="flex flex-wrap items-start gap-3">
        {previews.map((url, index) => (
          <figure key={url} className="relative w-32">
            <img src={url} alt={`Photo ${index + 1}`} className="h-36 w-32 rounded-lg border border-stone-200 object-cover" />
            {values.length > 1 && files[index] && (
              <div className="mt-1">
                <PhotoVariants values={values} ticked={tagged(files[index]!)} disabled={busy}
                  onChange={(next) => setTags(new Map(tags).set(files[index]!, next))} />
              </div>
            )}
            {index === 0 && <figcaption className="absolute left-1 top-1 rounded-full bg-brand-600 px-2 text-[10px] font-semibold text-white">Main</figcaption>}
            <button type="button" disabled={busy} aria-label={`Remove photo ${index + 1}`} onClick={() => setFiles(files.filter((_, i) => i !== index))}
              className="absolute -right-2 -top-2 h-6 w-6 rounded-full border border-stone-300 bg-white text-stone-600 shadow hover:text-red-700">×</button>
          </figure>
        ))}
        {files.length < maxPhotos && <Picker label="Add photos" multiple busy={busy} onPick={(picked) => setFiles([...files, ...picked].slice(0, maxPhotos))} />}
      </div>
    </Card>
  );

  return (
    <form onSubmit={submit} method="post" className="space-y-4">
      <ProductFields categories={categories} photos={photos}>
        <Card title="Sizes, variants and price">
          <VariantBuilder onValues={setValues} />
        </Card>
      </ProductFields>
      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-3 border-t border-stone-200 bg-white/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Add product"}</Button>
        {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
      </div>
    </form>
  );
}
