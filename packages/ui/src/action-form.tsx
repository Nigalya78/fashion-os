"use client";

import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import { Button, type ButtonVariant } from "./index";

export type FormState = { error?: string; field?: string; saved?: boolean };

interface Props {
  action: (previous: FormState, form: FormData) => Promise<FormState>;
  submit: string;
  variant?: ButtonVariant;
  children?: ReactNode;
  className?: string;
  /** Clear the fields after a successful save (for "add" forms). */
  resetOnSave?: boolean;
  confirm?: string;
  /** No "Saved." note, when the page itself shows the change. */
  quiet?: boolean;
}

export function ActionForm({ action, submit, variant, children, className = "space-y-3", resetOnSave, confirm, quiet }: Props) {
  const [state, dispatch, busy] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.saved && resetOnSave) ref.current?.reset();
    // Point at the field the server rejected.
    if (state.field) {
      const input = ref.current?.elements.namedItem(state.field);
      if (input instanceof HTMLElement) {
        input.setAttribute("aria-invalid", "true");
        input.focus();
        input.addEventListener("input", () => input.removeAttribute("aria-invalid"), { once: true });
      }
    }
  }, [state, resetOnSave]);

  return (
    <form
      ref={ref}
      action={dispatch}
      className={className}
      // Submitting this way keeps what was typed when the server rejects it.
      onSubmit={(event) => {
        event.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const data = new FormData(event.currentTarget);
        startTransition(() => dispatch(data));
      }}
    >
      {children}
      {state.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      {state.saved && !quiet && <p role="status" className="text-sm font-medium text-emerald-700">Saved.</p>}
      <Button type="submit" variant={variant} disabled={busy}>{busy ? "Working…" : submit}</Button>
    </form>
  );
}
