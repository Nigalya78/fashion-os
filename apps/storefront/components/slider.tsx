"use client";

import { ArrowIcon, BackIcon } from "@fashionos/ui";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** A sideways row with arrow buttons. It still scrolls by touch without them. */
export function Slider({ children }: { children: ReactNode }) {
  const track = useRef<HTMLUListElement>(null);
  // Arrows only when there is more than fits.
  const [more, setMore] = useState(false);
  useEffect(() => {
    const el = track.current!;
    const watch = new ResizeObserver(() => setMore(el.scrollWidth > el.clientWidth + 1));
    watch.observe(el);
    return () => watch.disconnect();
  }, [children]);
  const move = (direction: 1 | -1) =>
    track.current?.scrollBy({ left: direction * track.current.clientWidth * 0.8, behavior: "smooth" });
  const button = "flex h-10 w-10 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-700 hover:border-[var(--shop-primary)] hover:text-[var(--shop-primary)]";
  return (
    <>
      <ul ref={track} className="flex snap-x gap-4 overflow-x-auto pb-2 [scrollbar-width:none] sm:gap-5">{children}</ul>
      <div className={more ? "mt-5 flex gap-4" : "hidden"}>
        <span className="flex gap-2">
          <button type="button" onClick={() => move(-1)} aria-label="Scroll left" className={button}><BackIcon className="h-4 w-4" /></button>
          <button type="button" onClick={() => move(1)} aria-label="Scroll right" className={button}><ArrowIcon className="h-4 w-4" /></button>
        </span>
      </div>
    </>
  );
}
