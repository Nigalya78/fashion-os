"use client";

import { PASSWORD_MAX, PASSWORD_MIN, personName } from "@fashionos/core/validation";
import { AuthShell, Button, Field } from "@fashionos/ui";
import { TwoStep } from "@fashionos/ui/two-step";
import { twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

const authClient = createAuthClient({ plugins: [twoFactorClient()] });

export function AuthForm({ mode, next = "" }: { mode: "sign-in" | "sign-up"; next?: string }) {
  // Only an invite link may be returned to, so this cannot send anyone to another site.
  const then = /^\/join\/[\w-]{10,64}$/.test(next) ? next : "";
  const carry = then ? `?next=${encodeURIComponent(then)}` : "";
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [needsCode, setNeedsCode] = useState(false);
  const isSignUp = mode === "sign-up";

  const enter = () => {
    router.push(then || "/");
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
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    const name = isSignUp ? personName.safeParse(String(form.get("name"))) : null;
    if (name && !name.success) return setError(name.error.issues[0]?.message ?? "Enter your name");
    setError("");
    setBusy(true);
    const result = await (isSignUp
      ? authClient.signUp.email({ email, password, name: name!.data! })
      : authClient.signIn.email({ email, password })).catch(() => null);
    if (!result) {
      setError("Could not connect. Check your internet and try again.");
      setBusy(false);
      return;
    }
    const { data, error } = result;
    if (error) {
      setError(error.status === 429 ? "Too many attempts. Wait a minute and try again." : error.message ?? "Something went wrong");
      setBusy(false);
      return;
    }
    if (data && "twoFactorRedirect" in data) return setNeedsCode(true);
    enter();
  }

  return (
    <AuthShell
      title={isSignUp ? "Create your account" : "Welcome back"}
      subtitle={isSignUp ? "Set up your boutique's online shop." : "Sign in to manage your shop."}
      headline="Your boutique, open online."
      points={["Your own shop address", "Products with sizes, colours and stock", "Orders and payments in one place"]}
    >
      {needsCode ? <TwoStep verify={verify} /> : <form onSubmit={submit} method="post" className="space-y-4">
        {isSignUp && <Field label="Your name" name="name" required minLength={2} maxLength={80} autoComplete="name" />}
        <Field label="Email" name="email" type="email" required maxLength={254} autoComplete="email" />
        <Field label="Password" name="password" type="password" required minLength={isSignUp ? PASSWORD_MIN : undefined} maxLength={PASSWORD_MAX}
          autoComplete={isSignUp ? "new-password" : "current-password"} hint={isSignUp ? `At least ${PASSWORD_MIN} characters.` : undefined} />
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <Button type="submit" disabled={busy} className="w-full py-2.5">{isSignUp ? "Sign up" : "Sign in"}</Button>
        {!isSignUp && <p className="text-center text-sm"><Link href="/forgot" className="inline-block py-1 text-stone-600 hover:underline">Forgot your password?</Link></p>}
      </form>}
      <p className="mt-6 text-center text-sm text-stone-500">
        {isSignUp ? "Already have an account? " : "New here? "}
        <Link href={`${isSignUp ? "/sign-in" : "/sign-up"}${carry}`} className="font-semibold text-brand-700 hover:underline">
          {isSignUp ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </AuthShell>
  );
}
