"use client";

import { Button, controlClasses, Select } from "@fashionos/ui";
import { useState, useTransition } from "react";
import { createInviteAction } from "@/app/shop-actions";
import { at } from "@/lib/base-path";

/** Makes a link to send over WhatsApp. No email is needed. */
export function InviteLink({ storeSlug, shopName }: { storeSlug: string; shopName: string }) {
  const [role, setRole] = useState("STAFF");
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, start] = useTransition();

  const make = () => start(async () => {
    const result = await createInviteAction(storeSlug, role);
    setError(result.error ?? "");
    // A refused second try must not lose the link already made.
    if (!result.path) return;
    setLink(`${window.location.origin}${at(result.path)}`);
    setCopied(false);
  });

  return (
    <div className="space-y-3">
      <Select label="They can" value={role} onChange={(e) => setRole(e.target.value)}>
        <option value="STAFF">Manage products and orders</option>
        <option value="MANAGER">Also change the shop&apos;s look and details</option>
      </Select>
      <Button type="button" onClick={make} disabled={busy}>Create invite link</Button>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {link && (
        <div className="space-y-2 rounded-lg bg-emerald-50 p-3">
          <p className="text-sm font-medium text-emerald-900">Send this to them now. It works once, for 7 days, and is not shown again.</p>
          <input readOnly aria-label="Invite link" value={link} onFocus={(e) => e.target.select()} className={`${controlClasses} !mt-0`} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true))}>{copied ? "Copied" : "Copy"}</Button>
            <a href={`https://wa.me/?text=${encodeURIComponent(`Join ${shopName} on FashionOS: ${link}`)}`} target="_blank" rel="noreferrer"
              className="rounded-lg px-4 py-2 text-sm font-semibold text-emerald-800 hover:underline">Send on WhatsApp</a>
          </div>
        </div>
      )}
    </div>
  );
}
