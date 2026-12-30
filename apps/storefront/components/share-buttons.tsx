"use client";

import { useEffect, useState } from "react";

export function ShareButtons({ title }: { title: string }) {
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => setUrl(window.location.href), []);
  const link = "font-semibold text-[var(--shop-primary)] hover:underline";
  return (
    <p className="flex flex-wrap items-center gap-4 text-sm">
      <span className="opacity-60">Share:</span>
      <a className={link} href={`https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`} target="_blank" rel="noreferrer">WhatsApp</a>
      <button type="button" className={link} onClick={() => navigator.clipboard?.writeText(url).then(() => setCopied(true))}>{copied ? "Link copied" : "Copy link"}</button>
    </p>
  );
}
