"use client";

import { photoShows } from "@fashionos/core/checkout-rules";
import { useEffect, useRef, useState } from "react";

interface Shot { id: string; small: string; large: string; variants: string[] }
type Choice = { colour: string; extra: string };

/** The photos of whichever variant is chosen, plus those that show every variant. */
export function Gallery({ shots, title, initial }: { shots: Shot[]; title: string; initial: Choice }) {
  const [choice, setChoice] = useState(initial);
  const [picked, setPicked] = useState("");
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const change = (event: Event) => {
      const { colour, extra } = (event as CustomEvent<Choice>).detail;
      setChoice({ colour, extra });
      setPicked("");
    };
    window.addEventListener("variantchange", change);
    return () => window.removeEventListener("variantchange", change);
  }, []);

  // Photos ticked for this variant come first.
  const matching = shots.filter((s) => photoShows(s.variants, choice)).sort((a, b) => b.variants.length - a.variants.length);
  const list = matching.length ? matching : shots;
  const shot = list.find((s) => s.id === picked) ?? list[0]!;

  return (
    <div ref={root}>
      <img src={shot.large} alt={title} className="shop-card aspect-[4/5] w-full bg-white object-cover" />
      {list.length > 1 && (
        <ul className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {list.map((s, i) => (
            <li key={s.id} className="flex-none">
              <button type="button" onClick={() => setPicked(s.id)} aria-label={`Show photo ${i + 1}`} aria-current={s.id === shot.id}
                className={`block overflow-hidden rounded-lg border-2 ${s.id === shot.id ? "border-[var(--shop-primary)]" : "border-transparent"}`}>
                <img src={s.small} alt="" className="h-20 w-16 object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
