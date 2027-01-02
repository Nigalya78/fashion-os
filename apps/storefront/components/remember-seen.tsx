"use client";

import { useEffect } from "react";

/** Notes in a cookie that a product was looked at, for "Recently viewed". The shop does not store it. */
export function RememberSeen({ id }: { id: string }) {
  useEffect(() => {
    const before = document.cookie.split("; ").find((c) => c.startsWith("seen="))?.slice(5).split(".") ?? [];
    const ids = [id, ...before.filter((x) => x && x !== id)].slice(0, 8);
    document.cookie = `seen=${ids.join(".")}; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
  }, [id]);
  return null;
}
