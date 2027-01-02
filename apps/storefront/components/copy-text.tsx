"use client";

import { useState } from "react";

/** Something to type elsewhere, with a button to copy it. It can also be selected by hand. */
export function CopyText({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
      <strong className="min-w-0 select-all break-all">{text}</strong>
      <button type="button" aria-label={label} onClick={() => navigator.clipboard?.writeText(text).then(() => setCopied(true), () => {})}
        className="py-1 font-semibold text-[var(--shop-primary)] underline underline-offset-4">{copied ? "Copied" : "Copy"}</button>
    </span>
  );
}
