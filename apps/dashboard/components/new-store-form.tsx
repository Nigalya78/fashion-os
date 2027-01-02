"use client";

import { SLUG_PATTERN } from "@fashionos/core/validation";
import { Button, Card, Field } from "@fashionos/ui";
import { useActionState, useState } from "react";
import { createStoreAction } from "@/app/actions";

/** "Priya's Boutique" to "priyas-boutique". Only Latin letters and digits can be in a web address. */
const suggest = (name: string) =>
  name.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").slice(0, 40).replace(/^-+|-+$/g, "");

/** `host` is where shops live, such as "example.com". */
export function NewStoreForm({ host, payFirst }: { host: string; payFirst: boolean }) {
  const [state, action, busy] = useActionState(createStoreAction, { error: "" });
  const [name, setName] = useState("");
  // Null until the owner types their own; until then it follows the shop name.
  const [custom, setCustom] = useState<string | null>(null);
  const slug = custom ?? suggest(name);

  return (
    <Card title="Create a shop" description={payFirst ? "Next you choose monthly or yearly payment, and your shop opens." : "It goes live at its own web address."}>
      <form action={action} className="space-y-4">
        <Field label="Shop name" name="name" required minLength={2} maxLength={80} placeholder="Priya Boutique"
          value={name} onChange={(e) => setName(e.target.value)} aria-invalid={state.field === "name"} />
        <Field label="Web address for your shop" name="slug" required minLength={3} maxLength={40} placeholder="priya-boutique"
          pattern={SLUG_PATTERN} title="Letters, numbers and single hyphens" autoCapitalize="none" spellCheck={false}
          value={slug} onChange={(e) => setCustom(e.target.value.toLowerCase().replace(/\s+/g, "-"))}
          aria-invalid={state.field === "slug"}
          hint="This is your shop's link, not your street address." />
        <p className="break-all rounded-lg bg-stone-100 px-3 py-2 text-sm text-stone-600">
          Your link: <span className="font-semibold text-stone-900">{slug || "your-shop"}.{host}</span>
        </p>
        {state.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
        <Button type="submit" disabled={busy} className="w-full">{busy ? "Creating…" : "Create shop"}</Button>
      </form>
    </Card>
  );
}
