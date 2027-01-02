"use client";

import { PASSWORD_MAX, PASSWORD_MIN } from "@fashionos/core/validation";
import { AuthShell, Button, buttonClasses, Field } from "@fashionos/ui";
import Link from "next/link";
import { useState, useTransition, type FormEvent } from "react";
import { resetPasswordAction } from "@/app/actions";

export function ResetForm({ token }: { token: string }) {
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, start] = useTransition();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password"));
    start(async () => {
      const result = await resetPasswordAction(token, password).catch(() => ({ error: "Could not connect. Try again." }));
      setError(result.error ?? "");
      setSaved(!result.error);
    });
  }
  return (
    <AuthShell title={saved ? "Password changed" : "Choose a new password"} subtitle={saved ? "Sign in with your new password." : "You will be signed out on all your devices."}
      headline="Your boutique, open online." points={["Your own shop address", "Products with sizes, colours and stock", "Orders and payments in one place"]}>
      {saved ? <Link href="/sign-in" className={buttonClasses()}>Sign in</Link> : (
        <form onSubmit={submit} method="post" className="space-y-4">
          <Field label="New password" name="password" type="password" required minLength={PASSWORD_MIN} maxLength={PASSWORD_MAX} autoComplete="new-password" hint={`At least ${PASSWORD_MIN} characters.`} />
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <Button type="submit" disabled={busy} className="w-full py-2.5">{busy ? "Saving…" : "Save password"}</Button>
        </form>
      )}
    </AuthShell>
  );
}
