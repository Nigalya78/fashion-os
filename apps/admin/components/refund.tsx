import { Field } from "@fashionos/ui";
import { ActionForm, type FormState } from "@fashionos/ui/action-form";

/** Asks why, then sends a payment back. Without a question when only the refund itself is left to finish. */
export function Refund({ action, label, confirm, again }: { action: (previous: FormState, form: FormData) => Promise<FormState>; label: string; confirm: string; again?: boolean }) {
  if (again) return <ActionForm action={action} submit="Send money back" variant="danger" quiet />;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer whitespace-nowrap py-1 font-semibold text-stone-600">{label}</summary>
      <ActionForm action={action} submit="Send money back" variant="danger" quiet className="mt-3 max-w-md space-y-3" confirm={confirm}>
        <Field label="Why" name="reason" required maxLength={200} />
      </ActionForm>
    </details>
  );
}
