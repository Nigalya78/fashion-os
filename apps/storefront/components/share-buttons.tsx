"use client";

import { useEffect, useState } from "react";

export function ShareButtons({ title }: { title: string }) {
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const copy = () => (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject())
    .then(() => setCopied(true), () => setFailed(true));
  useEffect(() => setUrl(window.location.href), []);
  const link = "font-semibold text-[var(--shop-primary)] hover:underline";
  return (
    <p className="flex flex-wrap items-center gap-4 text-sm">
      <span className="opacity-60">Share:</span>
      <a className={link} href={`https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`} target="_blank" rel="noreferrer">WhatsApp</a>
      <button type="button" className={link} onClick={copy}>{copied ? "Link copied" : "Copy link"}</button>
      {failed && <input readOnly aria-label="Link to copy" value={url} onFocus={(e) => e.target.select()} className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-stone-900" />}
    </p>
  );
}
