"use client";

import { Button } from "@fashionos/ui";
import { useState, useTransition } from "react";
import {
  mainProductImageAction, productImageVariantsAction, removeCategoryImageAction, removeProductImageAction,
  uploadCategoryImageAction, uploadProductImageAction, type FormState,
} from "@/app/catalogue-actions";

/** Shrinks a phone photo in the browser, so uploads are quick and within the limit. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / bitmap.width, 2000 / bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff"; // JPEG has no transparency.
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail()), "image/jpeg", 0.88));
}

function useWork() {
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const run = (work: () => Promise<FormState | void>) =>
    start(async () => {
      setError("");
      try {
        const result = await work();
        if (result?.error) setError(result.error);
      } catch {
        setError("Something went wrong. Check your connection and try again.");
      }
    });
  return { busy, error, run };
}

/** Sends the chosen files one at a time, stopping at the first that is refused. */
export async function send(files: File[], upload: (form: FormData) => Promise<FormState>, variants: (file: File) => string[] = () => []): Promise<FormState | void> {
  for (const file of files) {
    let photo: Blob;
    try {
      photo = await shrink(file);
    } catch {
      return { error: `${file.name} is not a photo we can read. Use a JPG, PNG or WebP.` };
    }
    const form = new FormData();
    form.set("file", photo, "photo.jpg");
    for (const value of variants(file)) form.append("variants", value);
    const result = await upload(form);
    if (result.error) return result;
  }
}

export function Picker({ label, multiple, busy, onPick }: { label: string; multiple?: boolean; busy: boolean; onPick: (files: File[]) => void }) {
  return (
    <label className={`inline-flex cursor-pointer items-center rounded-lg border border-dashed border-stone-400 px-4 py-2 text-sm font-semibold text-stone-700 hover:border-brand-600 hover:text-brand-700 focus-within:ring-4 focus-within:ring-brand-100 ${busy ? "pointer-events-none opacity-60" : ""}`}>
      {busy ? "Working…" : label}
      <input type="file" accept="image/jpeg,image/png,image/webp" multiple={multiple} disabled={busy} className="sr-only"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length) onPick(files);
        }} />
    </label>
  );
}

/** "Which variants is this photo of?" Nothing ticked means all of them. */
export function PhotoVariants({ values, ticked, disabled, onChange }: {
  values: string[]; ticked: string[]; disabled?: boolean; onChange: (next: string[]) => void;
}) {
  return (
    <fieldset disabled={disabled} className="space-y-1">
      <legend className="text-[11px] font-medium text-stone-500">{ticked.length ? "Shows only:" : "Shows for all. Tap to limit:"}</legend>
      <div className="flex flex-wrap gap-1">
        {values.map((value) => {
          const on = ticked.includes(value);
          return (
            <button key={value} type="button" aria-pressed={on} onClick={() => onChange(on ? ticked.filter((v) => v !== value) : [...ticked, value])}
              className={`rounded-full border px-2.5 py-1 text-[11px] max-sm:py-2 font-medium ${on ? "border-brand-600 bg-brand-600 text-white" : "border-stone-300 text-stone-600 hover:border-brand-600"}`}>
              {value}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

const Problem = ({ text }: { text: string }) => (text ? <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{text}</p> : null);

export function PhotoManager({ storeSlug, productId, photos, values, max }: {
  storeSlug: string; productId: string; photos: { id: string; url: string; variants: string[] }[]; values: string[]; max: number;
}) {
  const { busy, error, run } = useWork();
  return (
    <div className="space-y-3">
      {photos.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {photos.map((photo, index) => (
            <li key={photo.id} className="overflow-hidden rounded-lg border border-stone-200">
              <div className="relative">
                <img src={photo.url} alt={`Photo ${index + 1}`} className="aspect-[4/5] w-full object-cover" />
                {index === 0 && <span className="absolute left-2 top-2 rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-semibold text-white">Main</span>}
              </div>
              <div className="space-y-1 p-2">
                {values.length > 1 && (
                  <PhotoVariants values={values} ticked={photo.variants} disabled={busy}
                    onChange={(next) => run(() => productImageVariantsAction(storeSlug, productId, photo.id, next))} />
                )}
                <div className="flex flex-wrap justify-between whitespace-nowrap">
                  {index > 0 ? (
                    <Button type="button" variant="ghost" disabled={busy} className="!px-2 !py-1" onClick={() => run(() => mainProductImageAction(storeSlug, productId, photo.id))}>Make main</Button>
                  ) : <span />}
                  <Button type="button" variant="danger" disabled={busy} className="!px-2 !py-1"
                    onClick={() => window.confirm("Remove this photo?") && run(() => removeProductImageAction(storeSlug, productId, photo.id))}>Remove</Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Problem text={error} />
      {photos.length < max && (
        <Picker label={photos.length ? "Add more photos" : "Add photos"} multiple busy={busy}
          onPick={(files) => run(() => send(files.slice(0, max - photos.length), (form) => uploadProductImageAction(storeSlug, productId, form)))} />
      )}
    </div>
  );
}

export function CategoryPhoto({ storeSlug, categoryId, hasPhoto }: { storeSlug: string; categoryId: string; hasPhoto: boolean }) {
  const { busy, error, run } = useWork();
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Picker label={hasPhoto ? "Change picture" : "Add a picture"} busy={busy}
          onPick={(files) => run(() => send(files, (form) => uploadCategoryImageAction(storeSlug, categoryId, form)))} />
        {hasPhoto && <Button type="button" variant="danger" disabled={busy} onClick={() => run(() => removeCategoryImageAction(storeSlug, categoryId))}>Remove picture</Button>}
      </div>
      <Problem text={error} />
    </div>
  );
}
