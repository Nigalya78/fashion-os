"use client";

import { useConfirm } from "@fashionos/ui/confirm";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

export interface FormField {
  name: string; label: string; type?: string; value?: string; hint?: string; maxLength?: number; autoComplete?: string;
  inputMode?: "numeric" | "text"; optional?: boolean; wide?: boolean; rows?: number;
}

/** A short form that shows mistakes beside the field they belong to and keeps what was typed. */
export function PostForm({ action, submit, fields = [], hidden = {}, confirm, plain, onSaved, children, className = "grid gap-4" }: {
  action: string; submit: string; fields?: FormField[]; hidden?: Record<string, string>; confirm?: string;
  /** A quiet button, for actions that are not the main one on the page. */
  plain?: boolean;
  /** Takes over after saving, with what was sent. */
  onSaved?: (form: FormData) => void; children?: React.ReactNode; className?: string;
}) {
  const router = useRouter();
  const { ask, dialog } = useConfirm({
    panel: "rounded-[var(--shop-radius,1rem)] bg-white", yes: "shop-button",
    no: "rounded-[var(--shop-button-radius)] border border-stone-300 px-4 py-2.5 text-sm font-semibold",
  });
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  useEffect(() => setReady(true), []);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (confirm && !(await ask({ text: confirm, yes: submit }))) return;
    setBusy(true);
    setError("");
    setErrors({});
    setMessage("");
    const sent = new FormData(form);
    const response = await fetch(action, { method: "POST", body: sent }).catch(() => null);
    const answer = await response?.json().catch(() => null);
    // A full page load, so everything on it is fresh.
    if (response?.ok && answer?.next) {
      const next = new URL(answer.next, window.location.href);
      const here = next.pathname === window.location.pathname && next.search === window.location.search;
      window.location.assign(next);
      // To a place on this same page, the browser only scrolls.
      if (here && next.hash) window.location.reload();
      return;
    }
    setBusy(false);
    if (response?.ok && onSaved) return onSaved(sent);
    if (response?.ok) {
      setMessage(answer?.message ?? "Saved.");
      if (!plain) form.reset();
      return router.refresh();
    }
    const known = Object.fromEntries(Object.entries((answer?.fields ?? {}) as Record<string, string>).filter(([name]) => fields.some((f) => f.name === name)));
    setErrors(known);
    const first = Object.keys(known)[0];
    if (first) return form.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
    setError(answer?.error ?? "Something went wrong. Check your connection and try again.");
  }

  return (
    // method="post" keeps what is typed out of the address even before the script loads.
    <form action={action} method="post" onSubmit={send} className={className} noValidate>
      {dialog}
      {Object.entries(hidden).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      {fields.map(({ name, label, value, hint, optional, wide, rows, ...rest }) => {
        const wrong = errors[name];
        const shared = {
          name, defaultValue: value, required: !optional, "aria-invalid": !!wrong, "aria-describedby": wrong || hint ? `${name}-note` : undefined,
          className: `shop-input ${wrong ? "!border-red-600" : ""}`, onChange: () => wrong && setErrors(({ [name]: _, ...others }) => others),
        };
        return (
          <label key={name} className={`block text-sm font-medium ${wide ? "col-span-full" : ""}`}>
            {label}{optional && <span className="font-normal opacity-75"> (optional)</span>}
            {rows ? <textarea rows={rows} maxLength={rest.maxLength} {...shared} /> : <input {...rest} {...shared} />}
            {(wrong || hint) && <span id={`${name}-note`} className={`mt-1 block font-normal ${wrong ? "text-red-700" : "opacity-75"}`}>{wrong || hint}</span>}
          </label>
        );
      })}
      {children}
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 col-span-full">{error}</p>}
      {message && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-900 col-span-full">{message}</p>}
      <button disabled={!ready || busy} className={plain
        ? "rounded-[var(--shop-button-radius)] border border-stone-300 px-4 py-2.5 text-sm font-semibold hover:border-[var(--shop-primary)] disabled:opacity-50"
        : "shop-button w-full col-span-full"}>{busy ? "Please wait…" : submit}</button>
    </form>
  );
}
