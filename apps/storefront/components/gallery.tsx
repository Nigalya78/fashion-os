"use client";

import { useEffect, useRef, useState } from "react";

interface Shot { id: string; small: string; large: string; colour: string }

/** The product's photos. Choosing a colour in the form jumps to that colour's photo. */
export function Gallery({ shots, title, colourOf }: { shots: Shot[]; title: string; colourOf: Record<string, string> }) {
  const [index, setIndex] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const shot = shots[index] ?? shots[0]!;

  useEffect(() => {
    const pick = (event: Event) => {
      const input = event.target as HTMLInputElement;
      if (input.name !== "variantId") return;
      const found = shots.findIndex((s) => s.colour && s.colour === colourOf[input.value]);
      if (found >= 0) setIndex(found);
    };
    const page = root.current?.closest("article");
    page?.addEventListener("change", pick);
    return () => page?.removeEventListener("change", pick);
  }, [shots, colourOf]);

  return (
    <div ref={root}>
      <img src={shot.large} alt={title} className="shop-card aspect-[4/5] w-full bg-white object-cover" />
      {shots.length > 1 && (
        <ul className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {shots.map((s, i) => (
            <li key={s.id} className="flex-none">
              <button type="button" onClick={() => setIndex(i)} aria-label={`Show photo ${i + 1}`} aria-current={i === index}
                className={`block overflow-hidden rounded-lg border-2 ${i === index ? "border-[var(--shop-primary)]" : "border-transparent"}`}>
                <img src={s.small} alt="" className="h-20 w-16 object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
