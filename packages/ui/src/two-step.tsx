"use client";

import { useState, type FormEvent } from "react";
import { Button, Field } from "./index";

/** The second sign-in step. `verify` returns an error message, or nothing when the code was right. */
export function TwoStep({ verify }: { verify: (code: string, backup: boolean) => Promise<string | undefined> }) {
  const [backup, setBackup] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const code = String(new FormData(event.currentTarget).get("code")).trim();
    const problem = await verify(code, backup).catch(() => "Could not check the code. Try again.");
    if (problem) {
      setError(problem);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} method="post" className="space-y-4">
      <Field key={String(backup)} label={backup ? "Backup code" : "Code from your authenticator app"} name="code" required autoFocus
        maxLength={backup ? 20 : 6} inputMode={backup ? "text" : "numeric"} pattern={backup ? undefined : "[0-9]{6}"}
        autoComplete="one-time-code" hint={backup ? "Each backup code works once." : "Six digits."} />
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <Button type="submit" disabled={busy} className="w-full py-2.5">Verify</Button>
      <Button type="button" variant="ghost" className="w-full" onClick={() => { setBackup(!backup); setError(""); }}>
        {backup ? "Use my authenticator app" : "Lost your phone? Use a backup code"}
      </Button>
    </form>
  );
}
