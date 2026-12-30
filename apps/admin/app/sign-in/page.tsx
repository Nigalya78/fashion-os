"use client";

import { AuthShell, Button, Field } from "@fashionos/ui";
import { TwoStep } from "@fashionos/ui/two-step";
import { twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

const authClient = createAuthClient({ plugins: [twoFactorClient()] });

export default function AdminSignIn() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [needsCode, setNeedsCode] = useState(false);

  const enter = () => {
    router.push("/");
    router.refresh();
  };

  async function verify(code: string, backup: boolean) {
    const { error } = backup ? await authClient.twoFactor.verifyBackupCode({ code }) : await authClient.twoFactor.verifyTotp({ code });
    if (error) return error.message ?? "That code is not right";
    enter();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    setBusy(true);
    const { data, error } = await authClient.signIn.email({
      email: String(form.get("email")),
      password: String(form.get("password")),
    });
    if (error) {
      setBusy(false);
      return setError(error.status === 429 ? "Too many attempts. Wait a minute and try again." : error.message ?? "Sign in failed");
    }
    if (data && "twoFactorRedirect" in data) return setNeedsCode(true);
    enter();
  }

  return (
    <AuthShell title="Platform admin" subtitle="Restricted to FashionOS staff." suffix="Admin"
      headline="Every shop, at a glance." points={["Shops, plans and status in one list"]}>
      {needsCode ? <TwoStep verify={verify} /> : <form onSubmit={submit} method="post" className="space-y-4">
        <Field label="Email" name="email" type="email" required maxLength={254} autoComplete="email" />
        <Field label="Password" name="password" type="password" required maxLength={128} autoComplete="current-password" />
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <Button type="submit" disabled={busy} className="w-full py-2.5">Sign in</Button>
      </form>}
    </AuthShell>
  );
}
