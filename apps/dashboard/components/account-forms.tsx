"use client";

import { PASSWORD_MAX, PASSWORD_MIN } from "@fashionos/core/validation";
import { Button, Field } from "@fashionos/ui";
import { TwoStepSetUp } from "@fashionos/ui/two-step-setup";
import { twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

const authClient = createAuthClient({ plugins: [twoFactorClient()] });

export function PasswordForm() {
  const [message, setMessage] = useState<{ error?: string; saved?: boolean }>({});
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    const { error } = await authClient.changePassword({
      currentPassword: String(data.get("current")), newPassword: String(data.get("next")), revokeOtherSessions: true,
    }).catch(() => ({ error: { message: "Could not connect. Try again." } }));
    setBusy(false);
    setMessage(error ? { error: error.message ?? "Could not change it" } : { saved: true });
    if (!error) form.reset();
  }
  return (
    <form onSubmit={submit} method="post" className="max-w-sm space-y-4">
      <Field label="Current password" name="current" type="password" required maxLength={PASSWORD_MAX} autoComplete="current-password" />
      <Field label="New password" name="next" type="password" required minLength={PASSWORD_MIN} maxLength={PASSWORD_MAX} autoComplete="new-password" hint={`At least ${PASSWORD_MIN} characters.`} />
      {message.error && <p role="alert" className="text-sm text-red-700">{message.error}</p>}
      {message.saved && <p role="status" className="text-sm font-medium text-emerald-700">Password changed. Other devices were signed out.</p>}
      <Button type="submit" disabled={busy}>Change password</Button>
    </form>
  );
}

export function TwoStepSettings({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(false);
  const [error, setError] = useState("");
  if (enabled) {
    return (
      <form method="post" className="max-w-sm space-y-4" onSubmit={async (event) => {
        event.preventDefault();
        const { error } = await authClient.twoFactor.disable({ password: String(new FormData(event.currentTarget).get("password")) })
          .catch(() => ({ error: { message: "Could not connect. Try again." } }));
        if (error) return setError(error.message ?? "Could not turn it off");
        router.refresh();
      }}>
        <p className="text-sm text-emerald-700">Two-step login is on.</p>
        <Field label="Your password" name="password" type="password" required maxLength={PASSWORD_MAX} autoComplete="current-password" />
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <Button type="submit" variant="danger">Turn off</Button>
      </form>
    );
  }
  if (!on) return <Button type="button" variant="secondary" onClick={() => setOn(true)}>Set up two-step login</Button>;
  return (
    <div className="max-w-sm">
      <TwoStepSetUp
        enable={async (password) => {
          const { data, error } = await authClient.twoFactor.enable({ password });
          return error || !data || !("totpURI" in data) ? { error: error?.message ?? "Could not start. Try again." } : (data as { totpURI: string; backupCodes: string[] });
        }}
        verify={async (code) => {
          const { error } = await authClient.twoFactor.verifyTotp({ code });
          if (error) return error.message ?? "That code is not right";
          router.refresh();
        }} />
    </div>
  );
}
