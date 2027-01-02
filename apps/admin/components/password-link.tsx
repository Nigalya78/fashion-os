"use client";

import { Button, controlClasses } from "@fashionos/ui";
import { useConfirm } from "@fashionos/ui/confirm";
import { useState, useTransition } from "react";
import { passwordLinkAction } from "@/app/actions";

/** For a seller who forgot their password. It goes to the email they sign in with, which proves who they are. */
export function PasswordLink({ userId, name, email }: { userId: string; name: string; email: string }) {
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, start] = useTransition();
  const { ask, dialog } = useConfirm();
  const make = async () => {
    if (!(await ask({ text: `Make a new password link for ${name}? Send it only to ${email}.`, yes: "Make link" }))) return;
    start(async () => {
      const result = await passwordLinkAction(userId).catch(() => ({ error: "Could not make a link. Try again.", link: undefined }));
      setError(result.error ?? "");
      if (result.link) setLink(result.link);
    });
  };
  const body = `Hello ${name},\n\nUse this link to choose a new password for FashionOS. It works once, for 24 hours:\n${link}\n\nIf you did not ask for this, ignore it.`;
  return (
    <div className="min-w-0">
      {dialog}
      {link ? (
        <div className="space-y-2 rounded-lg bg-emerald-50 p-3 text-left">
          <p className="text-xs text-emerald-900">Works once, for 24 hours. Not shown again.</p>
          <input readOnly aria-label={`Password link for ${name}`} value={link} onFocus={(e) => e.target.select()} className={`${controlClasses} !mt-0`} />
          <div className="flex flex-wrap gap-2">
            <a href={`mailto:${email}?subject=${encodeURIComponent("Your new FashionOS password")}&body=${encodeURIComponent(body)}`} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white">Email it</a>
            <Button type="button" variant="secondary" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true))}>{copied ? "Copied" : "Copy"}</Button>
          </div>
        </div>
      ) : <Button type="button" variant="secondary" disabled={busy} onClick={make}>New password link</Button>}
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </div>
  );
}
