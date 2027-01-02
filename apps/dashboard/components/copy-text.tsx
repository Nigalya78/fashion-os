"use client";

import { useState } from "react";

export function CopyText({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="flex items-center justify-between gap-3">
      <span className="select-all break-all font-mono">{text}</span>
      <button type="button" aria-label={`Copy the ${label} ${text}`} onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true), () => {})}
        className="flex-none rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-stone-100">{copied ? "Copied" : "Copy"}</button>
    </span>
  );
}
