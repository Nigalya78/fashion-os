"use client";

import { SLUG_PATTERN } from "@fashionos/core/validation";
import { Button, Card, Field } from "@fashionos/ui";
import { useActionState } from "react";
import { createStoreAction } from "@/app/actions";

export function NewStoreForm() {
  const [state, action, busy] = useActionState(createStoreAction, { error: "" });
  return (
    <Card title="Create a shop" description="It goes live at its own address.">
      <form action={action} className="space-y-4">
        <Field label="Shop name" name="name" required minLength={2} maxLength={80} placeholder="Priya Boutique"
          defaultValue={state.values?.name} aria-invalid={state.field === "name"} />
        <Field label="Shop address" name="slug" required minLength={3} maxLength={40} placeholder="priya"
          pattern={SLUG_PATTERN} title="Letters, numbers and single hyphens"
          defaultValue={state.values?.slug} aria-invalid={state.field === "slug"}
          hint="Letters, numbers and hyphens." />
        {state.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
        <Button type="submit" disabled={busy} className="w-full">{busy ? "Creating…" : "Create shop"}</Button>
      </form>
    </Card>
  );
}
