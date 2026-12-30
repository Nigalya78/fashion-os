"use client";

import { Button, Field } from "@fashionos/ui";
import { createAuthClient } from "better-auth/react";
import { twoFactorClient } from "better-auth/client/plugins";
import { useRouter } from "next/navigation";
import qrcode from "qrcode-generator";
import { useState, type FormEvent } from "react";

const authClient = createAuthClient({ plugins: [twoFactorClient()] });

export function SetUp() {
  const router = useRouter();
  const [setup, setSetup] = useState<{ totpURI: string; backupCodes: string[] } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get(setup ? "code" : "password"));
    setError("");
    setBusy(true);
    if (!setup) {
      const { data, error } = await authClient.twoFactor.enable({ password: value });
      if (error || !data || !("totpURI" in data)) setError(error?.message ?? "Could not start. Try again.");
      else setSetup(data as { totpURI: string; backupCodes: string[] });
      setBusy(false);
      return;
    }
    const { error } = await authClient.twoFactor.verifyTotp({ code: value.trim() });
    if (error) {
      setError(error.message ?? "That code is not right");
      setBusy(false);
      return;
    }
    router.push("/");
    router.refresh();
  }

  let picture = "";
  if (setup) {
    const qr = qrcode(0, "M");
    qr.addData(setup.totpURI);
    qr.make();
    picture = qr.createDataURL(5, 8);
  }

  return (
    <form onSubmit={submit} method="post" className="space-y-4">
      {!setup ? (
        <Field key="password" label="Your password" name="password" type="password" required maxLength={128} autoComplete="current-password" />
      ) : (
        <>
          <p className="text-sm text-stone-600">1. Scan this with Google Authenticator, Microsoft Authenticator or a similar app.</p>
          <img src={picture} alt="QR code for your authenticator app" className="mx-auto rounded-lg border border-stone-200" />
          <p className="break-all text-center text-xs text-stone-500">Or type this key: <code className="font-semibold">{new URL(setup.totpURI).searchParams.get("secret")}</code></p>
          <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-semibold">2. Save these backup codes now. They are not shown again.</p>
            <ul className="mt-2 grid grid-cols-2 gap-1 font-mono text-xs">{setup.backupCodes.map((c) => <li key={c}>{c}</li>)}</ul>
          </div>
          <Field key="code" label="3. Enter the six-digit code" name="code" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" />
        </>
      )}
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <Button type="submit" disabled={busy} className="w-full py-2.5">{setup ? "Turn on" : "Continue"}</Button>
    </form>
  );
}
