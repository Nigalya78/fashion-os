"use client";

import { useState } from "react";

/** Something to type elsewhere, with a button to copy it. It can also be selected by hand. */
export function CopyText({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"" | "copied" | "failed">("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed"); // Old browsers, and pages opened without https, have no clipboard.
    }
  };
  return (
    <span className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
      <strong className="min-w-0 select-all break-all">{text}</strong>
      <button type="button" aria-label={label} onClick={copy}
        className="py-1 font-semibold text-[var(--shop-primary)] underline underline-offset-4">{state === "copied" ? "Copied" : "Copy"}</button>
      <span role="status" className={state === "failed" ? "w-full text-sm" : "sr-only"}>{state === "failed" ? "Could not copy. Press and hold it to copy it yourself." : state === "copied" ? "Copied" : ""}</span>
    </span>
  );
}
