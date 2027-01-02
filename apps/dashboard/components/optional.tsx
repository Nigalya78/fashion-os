"use client";

import type { ReactNode } from "react";

/** A part of a form that stays closed until wanted, so the form looks as short as it is. */
export function Optional({ title, hint = "Optional", open, children }: { title: string; hint?: string; open?: boolean; children: ReactNode }) {
  return (
    // A mistake inside opens it, or the browser would refuse to save without saying why.
    <details open={open} onInvalidCapture={(e) => { e.currentTarget.open = true; }} className="rounded-xl border border-stone-200 bg-white shadow-sm">
      <summary className="cursor-pointer px-5 py-4 font-semibold text-stone-900">
        {title} <span className="ml-1 text-sm font-normal text-stone-500">{hint}</span>
      </summary>
      <div className="border-t border-stone-100 p-5">{children}</div>
    </details>
  );
}
