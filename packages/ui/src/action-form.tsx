"use client";

import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import { useConfirm } from "./confirm";
import { Button, type ButtonVariant } from "./index";

export type FormState = { error?: string; field?: string; saved?: boolean; /** Where to go next, with a full page load. */ next?: string };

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
  const { ask, dialog } = useConfirm();

  useEffect(() => {
    if (state.next) window.location.assign(state.next);
    if (state.saved && resetOnSave) ref.current?.reset();
    // Point at the field the server rejected.
    if (state.field) {
      const input = ref.current?.elements.namedItem(state.field);
      if (input instanceof HTMLElement) {
        input.setAttribute("aria-invalid", "true");
        const closed = input.closest("details");
        if (closed) closed.open = true;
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
      onSubmit={async (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        if (confirm && !(await ask({ text: confirm, yes: submit, danger: variant === "danger" }))) return;
        startTransition(() => dispatch(data));
      }}
    >
      {dialog}
      {children}
      {state.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      {state.saved && !quiet && !state.next && <p role="status" className="text-sm font-medium text-emerald-700">Saved.</p>}
      <Button type="submit" variant={variant} disabled={busy || !!state.next}>{busy || state.next ? "Working…" : submit}</Button>
    </form>
  );
}
