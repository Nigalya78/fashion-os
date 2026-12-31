"use client";

import { ArrowIcon, BackIcon } from "@fashionos/ui";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export interface Slide {
  id: string;
  heading: string;
  text: string;
  button: string;
  link: string;
  image: string;
}

/** The seller's banners, one at a time. Swipe, or use the arrows and dots. */
export function Banners({ slides, template }: { slides: Slide[]; template: "modern" | "classic" | "soft" }) {
  const track = useRef<HTMLDivElement>(null);
  const paused = useRef(false);
  const [at, setAt] = useState(0);
  const [stopped, setStopped] = useState(false);
  const [still, setStill] = useState(false);
  useEffect(() => setStill(window.matchMedia("(prefers-reduced-motion: reduce)").matches), []);
  const go = (index: number) => {
    const el = track.current;
    el?.scrollTo({ left: ((index + slides.length) % slides.length) * el.clientWidth, behavior: "smooth" });
  };

  useEffect(() => {
    if (stopped || slides.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      const el = track.current;
      if (!el || paused.current || document.hidden) return;
      const next = (Math.round(el.scrollLeft / el.clientWidth) + 1) % slides.length;
      el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
    }, 6000);
    return () => clearInterval(timer);
  }, [slides.length, stopped]);

  // Modern runs edge to edge; classic is framed with centred words; soft is a rounded card.
  const look = {
    modern: { frame: "shop-band !px-0", slide: "min-h-[24rem] sm:min-h-[30rem] lg:min-h-[34rem]" },
    classic: { frame: "pt-4 sm:pt-6", slide: "min-h-[24rem] sm:min-h-[30rem] lg:min-h-[34rem]" },
    soft: { frame: "pt-4 sm:pt-6", slide: "min-h-[22rem] rounded-[2rem] sm:min-h-[28rem] sm:rounded-[2.5rem]" },
  }[template];
  const centred = template === "classic";
  // Modern fills the window, so its arrows keep to the page width. The others are framed already.
  const ends = template === "modern" ? ["left-[max(2rem,calc(50vw-42rem))]", "right-[max(2rem,calc(50vw-42rem))]"] : ["left-4", "right-4"];
  const arrow = "absolute top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-stone-800 shadow hover:bg-white sm:flex";

  return (
    <section aria-label="Offers" aria-roledescription="carousel" className={`relative ${look.frame}`}
      onPointerEnter={() => (paused.current = true)} onPointerLeave={() => (paused.current = false)}
      onFocus={() => (paused.current = true)} onBlur={() => (paused.current = false)}>
      <div ref={track} onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="shop-banners flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]">
        {slides.map((s, index) => (
          <Link key={s.id} href={s.link} inert={index !== at} className={`relative flex w-full flex-none snap-start overflow-hidden bg-[var(--shop-primary)] text-white ${look.slide}`}>
            {s.image ? (
              <>
                <img src={s.image} alt="" fetchPriority={index ? "low" : "high"} loading={index ? "lazy" : "eager"} className="absolute inset-0 h-full w-full object-cover" />
                <span className={`absolute inset-0 ${centred ? "bg-black/55" : "bg-gradient-to-t from-black/75 via-black/25 to-transparent sm:bg-gradient-to-r sm:from-black/70 sm:via-black/30"}`} />
              </>
            ) : (
              <>
                <span aria-hidden className="absolute -right-16 -top-24 h-80 w-80 rounded-full bg-white/10" />
                <span aria-hidden className="absolute -bottom-32 right-1/4 h-72 w-72 rounded-full bg-black/10" />
              </>
            )}
            {centred && <span aria-hidden className="pointer-events-none absolute inset-3 border border-white/60 sm:inset-5" />}
            <span className={`relative flex w-full flex-col justify-end px-6 pb-12 pt-8 sm:justify-center sm:px-14 ${s.image && !centred ? "items-start text-left sm:max-w-[60%]" : "items-center justify-center text-center"}`}>
              <span className={`shop-heading font-bold leading-[1.05] [overflow-wrap:anywhere] ${centred ? "text-4xl sm:text-6xl" : "text-3xl sm:text-5xl lg:text-6xl"}`}>{s.heading}</span>
              {s.text && <span className="mt-3 max-w-md text-sm leading-relaxed text-white/90 sm:text-lg">{s.text}</span>}
              <span className="mt-6 inline-flex items-center gap-2 rounded-[var(--shop-button-radius)] bg-white px-6 py-3 text-sm font-bold uppercase tracking-wide text-stone-900">
                {s.button || "Shop now"} <ArrowIcon className="h-4 w-4" />
              </span>
            </span>
          </Link>
        ))}
      </div>
      {slides.length > 1 && (
        <>
          <button type="button" onClick={() => go(at - 1)} aria-label="Previous banner" className={`${arrow} ${ends[0]}`}><BackIcon className="h-4 w-4" /></button>
          <button type="button" onClick={() => go(at + 1)} aria-label="Next banner" className={`${arrow} ${ends[1]}`}><ArrowIcon className="h-4 w-4" /></button>
          <div className="absolute inset-x-0 bottom-1 flex justify-center">
            {slides.map((s, i) => (
              <button key={s.id} type="button" onClick={() => go(i)} aria-label={`Banner ${i + 1}`} aria-current={i === at} className="p-2">
                <span className={`block h-2 rounded-full bg-white shadow transition-all ${i === at ? "w-6" : "w-2 opacity-60"}`} />
              </button>
            ))}
            {!still && <button type="button" onClick={() => setStopped(!stopped)} aria-label={stopped ? "Play banners" : "Pause banners"} className="p-2 text-white drop-shadow">
              <svg viewBox="0 0 8 8" aria-hidden className="h-2.5 w-2.5 fill-current">
                <path d={stopped ? "M1 0l7 4-7 4z" : "M1 0h2v8H1zM5 0h2v8H5z"} />
              </svg>
            </button>}
          </div>
        </>
      )}
    </section>
  );
}
