"use client";

import { useState } from "react";

export function CopyText({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"" | "copied" | "failed">("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  };
  return (
    <span className="flex items-center justify-between gap-3">
      <span>
        <span className="select-all break-all font-mono">{text}</span>
        <span role="status" className={state === "failed" ? "block text-xs text-red-700" : "sr-only"}>{state === "failed" ? "Could not copy. Select it and copy it yourself." : state === "copied" ? "Copied" : ""}</span>
      </span>
      <button type="button" aria-label={`Copy the ${label} ${text}`} onClick={copy}
        className="flex-none rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-stone-100">{state === "copied" ? "Copied" : "Copy"}</button>
    </span>
  );
}
