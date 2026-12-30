"use client";

import qrcode from "qrcode-generator";
import { useState, type FormEvent } from "react";
import { Button, Field } from "./index";

interface Setup { totpURI: string; backupCodes: string[] }

/** Password, then a QR code and backup codes, then one code to confirm. */
export function TwoStepSetUp({ enable, verify }: {
  enable: (password: string) => Promise<Setup | { error: string }>;
  /** Returns an error message, or nothing when the code was right. */
  verify: (code: string) => Promise<string | undefined>;
}) {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get(setup ? "code" : "password"));
    setError("");
    setBusy(true);
    if (setup) {
      const problem = await verify(value.trim()).catch(() => "Could not check the code. Try again.");
      if (problem) setError(problem);
      else return;
    } else {
      const result = await enable(value).catch(() => ({ error: "Something went wrong. Try again." }));
      if ("error" in result) setError(result.error);
      else setSetup(result);
    }
    setBusy(false);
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
