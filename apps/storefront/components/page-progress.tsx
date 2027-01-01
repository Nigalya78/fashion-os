"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/** A thin moving line at the top from the moment a link is pressed until its page is there. */
export function PageProgress() {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const [busy, setBusy] = useState(false);

  useEffect(() => setBusy(false), [pathname, query]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const press = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a");
      // The cart link opens a panel, and some links open another tab.
      if (!link || link.hasAttribute("data-panel") || event.button || event.metaKey || event.ctrlKey || event.shiftKey || link.target === "_blank" || link.hasAttribute("download")) return;
      const to = new URL(link.href, window.location.href);
      if (to.origin !== window.location.origin || (to.pathname === window.location.pathname && to.search === window.location.search)) return;
      setBusy(true);
      // If the page never comes, the line must not stay for good.
      clearTimeout(timer);
      timer = setTimeout(() => setBusy(false), 15_000);
    };
    window.addEventListener("click", press, true);
    return () => {
      window.removeEventListener("click", press, true);
      clearTimeout(timer);
    };
  }, []);

  return busy ? <div role="progressbar" aria-label="Loading page" className="shop-progress" /> : null;
}
