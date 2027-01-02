"use client";

import { Button, Field } from "@fashionos/ui";
import { useState, useTransition, type FormEvent } from "react";
import { forgotPasswordAction } from "@/app/actions";

export function ForgotForm() {
  const [sent, setSent] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email"));
    start(async () => {
      const result = await forgotPasswordAction(email).catch(() => ({ error: "Could not connect. Try again." }));
      setError(result.error ?? "");
      if (!result.error) setSent(email);
    });
  }
  if (sent) return <p role="status" className="break-words rounded-lg bg-emerald-50 px-3 py-3 text-sm text-emerald-900">If {sent} has an account, a link is on its way. Look in your spam folder too.</p>;
  return (
    <form onSubmit={submit} method="post" className="space-y-4">
      <Field label="Email" name="email" type="email" required maxLength={254} autoComplete="email" />
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <Button type="submit" disabled={busy} className="w-full py-2.5">{busy ? "Sending…" : "Send me a link"}</Button>
    </form>
  );
}
