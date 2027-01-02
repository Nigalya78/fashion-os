"use client";

import { Button } from "@fashionos/ui";
import { useConfirm } from "@fashionos/ui/confirm";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  mainProductImageAction, productImageVariantsAction, removeProductImageAction, type FormState,
} from "@/app/catalogue-actions";
import { at } from "@/lib/base-path";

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

const shrunk = new WeakMap<File, Promise<Blob>>();
let queue: Promise<unknown> = Promise.resolve();

/** Shrinks photos as soon as they are chosen, so saving only has to send them. One at a time, as each takes a lot of a phone's memory. */
export function prepare(files: File[]) {
  for (const file of files) {
    if (shrunk.has(file)) continue;
    const work = queue.then(() => shrink(file));
    shrunk.set(file, work);
    queue = work.catch(() => {});
  }
}

/** Sends the chosen files a few at a time, and starts no more once one is refused. */
export async function send(files: File[], upload: (form: FormData, index: number) => Promise<FormState>, onSaved?: (count: number) => void): Promise<FormState | void> {
  prepare(files);
  let next = 0;
  let saved = 0;
  let problem: FormState | undefined;
  const worker = async () => {
    while (next < files.length && !problem) {
      const index = next++;
      const photo = await shrunk.get(files[index]!)!.catch(() => null);
      if (!photo) {
        problem ??= { error: `${files[index]!.name} is not a photo we can read. Use a JPG, PNG or WebP.` };
        return;
      }
      const form = new FormData();
      form.set("file", photo, "photo.jpg");
      const result = await upload(form, index).catch(() => ({ error: "Could not send a photo. Check your connection and try again." }));
      if (result.error) problem ??= result;
      else onSaved?.(++saved);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return problem;
}

/** Words for while photos are being sent. */
export const savingPhoto = (saved: number, all: number) => `Saving photo ${Math.min(saved + 1, all)} of ${all}…`;

/** Sends a product's photos. They keep the order they were chosen in, starting at the place given. */
export function sendProductPhotos({ storeSlug, productId, files, place, variants, onSaved }: {
  storeSlug: string; productId: string; files: File[]; place: number; variants?: (file: File) => string[]; onSaved?: (count: number) => void;
}) {
  return send(files, async (form, index) => {
    form.set("shop", storeSlug);
    form.set("product", productId);
    form.set("place", String(place + index));
    for (const value of variants?.(files[index]!) ?? []) form.append("variants", value);
    const response = await fetch(at("/api/photos"), { method: "POST", body: form });
    return response.json();
  }, onSaved);
}

export function Picker({ label, multiple, busy, working = "Working…", onPick }: { label: string; multiple?: boolean; busy: boolean; /** Shown while busy. */ working?: string; onPick: (files: File[]) => void }) {
  return (
    <label className={`inline-flex cursor-pointer items-center rounded-lg border border-dashed border-stone-400 px-4 py-2 text-sm font-semibold text-stone-700 hover:border-brand-600 hover:text-brand-700 focus-within:ring-4 focus-within:ring-brand-100 ${busy ? "pointer-events-none opacity-60" : ""}`}>
      {busy ? working : label}
      <input type="file" accept="image/jpeg,image/png,image/webp" multiple={multiple} disabled={busy} className="sr-only"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (!files.length) return;
          prepare(files);
          onPick(files);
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

export function PhotoManager({ storeSlug, productId, photos, values, max, nextPlace }: {
  storeSlug: string; productId: string; photos: { id: string; url: string; variants: string[] }[]; values: string[]; max: number; /** Where the next photo goes. */ nextPlace: number;
}) {
  const { busy, error, run } = useWork();
  const { ask, dialog } = useConfirm();
  const router = useRouter();
  const [progress, setProgress] = useState("");
  const add = (files: File[]) => run(async () => {
    const show = (saved: number) => setProgress(savingPhoto(saved, files.length));
    show(0);
    const problem = await sendProductPhotos({ storeSlug, productId, files, place: nextPlace, onSaved: show });
    setProgress("");
    router.refresh(); // Even after a problem: some of them may be saved.
    return problem;
  });
  return (
    <div className="space-y-3">
      {dialog}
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
                <div className="flex flex-wrap whitespace-nowrap">
                  {index > 0 && (
                    <Button type="button" variant="ghost" disabled={busy} className="!px-2 !py-1" onClick={() => run(() => mainProductImageAction(storeSlug, productId, photo.id))}>Make main</Button>
                  )}
                  <Button type="button" variant="danger" disabled={busy} className="!px-2 !py-1"
                    onClick={async () => (await ask({ text: "Remove this photo?", yes: "Remove", danger: true })) && run(() => removeProductImageAction(storeSlug, productId, photo.id))}>Remove</Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Problem text={error} />
      {photos.length < max && (
        <Picker label={photos.length ? "Add more photos" : "Add photos"} multiple busy={busy} working={progress || undefined} onPick={(files) => add(files.slice(0, max - photos.length))} />
      )}
    </div>
  );
}
