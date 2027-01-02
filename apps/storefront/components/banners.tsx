"use client";

import { ArrowIcon, BackIcon } from "@fashionos/ui";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

export interface Slide {
  id: string;
  /** A few words above the heading, such as how long the offer lasts. */
  label: string;
  heading: string;
  text: string;
  button: string;
  link: string;
  /** Fills whatever box it is put in. */
  picture: ReactNode;
}

type Template = "modern" | "classic" | "soft";

const button = "mt-6 inline-flex items-center gap-2 rounded-[var(--shop-button-radius)] px-7 py-3.5 text-sm font-semibold transition group-hover:gap-3";
const heading = "shop-heading text-balance [overflow-wrap:anywhere]";

/** The words never sit on the photo itself, so any picture works and every word can be read. */
function Banner({ slide: s, template }: { slide: Slide; template: Template }) {
  const go = <>{s.button || "Shop now"} <ArrowIcon className="h-4 w-4" /></>;

  // A tall photo with a framed card laid over its edge, like an invitation: below it on a phone, beside it on a wide screen.
  if (template === "classic") {
    return (
      <span className="flex w-full flex-col md:grid md:grid-cols-12 md:items-center">
        <span className="block h-80 flex-none overflow-hidden sm:h-[28rem] md:col-span-7 md:col-start-6 md:row-start-1 lg:h-[34rem]">{s.picture}</span>
        <span className="relative mx-4 -mt-16 mb-1 flex flex-1 flex-col items-center justify-center bg-white px-6 py-9 text-center text-stone-900 shadow-xl sm:mx-10 sm:px-12 md:z-10 md:col-span-6 md:col-start-1 md:row-start-1 md:mx-0 md:my-6 md:ml-1 md:px-10 md:py-14 lg:px-14 lg:py-20">
          <span aria-hidden className="pointer-events-none absolute inset-2 border border-[var(--shop-primary)]/30" />
          {s.label && <span className="mb-3 text-[11px] font-semibold uppercase tracking-[0.28em] text-[var(--shop-primary)]">{s.label}</span>}
          <span className={`${heading} text-3xl font-bold leading-[1.1] sm:text-4xl lg:text-6xl`}>{s.heading}</span>
          {s.text && <span className="shop-heading mt-3 max-w-lg text-lg italic text-stone-600">{s.text}</span>}
          <span className={`${button} bg-[var(--shop-primary)] uppercase tracking-[0.14em] text-white`}>{go}</span>
        </span>
      </span>
    );
  }

  // A rounded card in the shop's colour, with the photo in a round-topped window.
  if (template === "soft") {
    return (
      <span className="grid w-full items-center gap-6 overflow-hidden rounded-[2rem] bg-[color-mix(in_srgb,var(--shop-primary)_90%,black)] px-5 pt-6 text-white sm:rounded-[2.5rem] md:grid-cols-[1.1fr_1fr] md:gap-4 md:px-12 md:pt-10 lg:px-16">
        <span className="flex flex-col items-center text-center md:items-start md:pb-10 md:text-left">
          {s.label && <span className="mb-4 rounded-full bg-white px-4 py-1.5 text-xs font-bold text-[color-mix(in_srgb,var(--shop-primary)_90%,black)]">{s.label}</span>}
          <span className={`${heading} text-3xl font-extrabold leading-[1.08] sm:text-5xl lg:text-6xl`}>{s.heading}</span>
          {s.text && <span className="mt-4 max-w-md leading-relaxed text-white/90 sm:text-lg">{s.text}</span>}
          <span className={`${button} bg-white text-stone-900`}>{go}</span>
        </span>
        <span className="mx-auto block h-64 w-full max-w-xs self-end overflow-hidden rounded-t-full border-x-8 border-t-8 border-white/25 sm:h-80 sm:max-w-sm lg:h-[26rem]">{s.picture}</span>
      </span>
    );
  }

  // Half words, half photo, from edge to edge.
  return (
    <span className="grid w-full bg-[color-mix(in_srgb,var(--shop-primary)_9%,white)] text-stone-900 max-md:grid-rows-[auto_1fr] md:min-h-[30rem] md:grid-cols-2 lg:min-h-[36rem]">
      <span className="relative block h-72 overflow-hidden sm:h-96 md:order-2 md:h-auto"><span className="absolute inset-0 block">{s.picture}</span></span>
      <span className="flex flex-col items-start justify-center px-5 py-9 sm:px-10 md:py-16 md:pl-[calc(50vw-50cqw)] md:pr-12">
        {s.label && <span className="mb-4 text-xs font-semibold uppercase tracking-[0.25em] text-[color-mix(in_srgb,var(--shop-primary)_85%,black)]">{s.label}</span>}
        <span className={`${heading} max-w-xl text-4xl font-medium leading-[1.05] sm:text-5xl lg:text-7xl`}>{s.heading}</span>
        {s.text && <span className="mt-4 max-w-md leading-relaxed text-stone-600 sm:text-lg">{s.text}</span>}
        <span className={`${button} bg-stone-900 uppercase tracking-[0.1em] text-white`}>{go}</span>
      </span>
    </span>
  );
}

/** The seller's banners, one at a time. Swipe, or use the arrows and dots under them. */
export function Banners({ slides, template }: { slides: Slide[]; template: Template }) {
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

  const control = "flex h-10 w-10 items-center justify-center rounded-full hover:bg-current/10";
  return (
    // The container lets a banner that runs edge to edge line its words up with the rest of the page.
    <div className="@container">
    <section aria-label="Offers" aria-roledescription="carousel" className={template === "modern" ? "shop-band !px-0" : "pt-4 sm:pt-6"}
      onPointerEnter={() => (paused.current = true)} onPointerLeave={() => (paused.current = false)}
      onFocus={() => (paused.current = true)} onBlur={() => (paused.current = false)}>
      <div ref={track} onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="shop-banners flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]">
        {slides.map((s, index) => (
          <Link key={s.id} href={s.link} inert={index !== at} className="group flex w-full flex-none snap-start"><Banner slide={s} template={template} /></Link>
        ))}
      </div>
      {slides.length > 1 && (
        <div className="flex items-center justify-center gap-1 pt-3">
          <button type="button" onClick={() => go(at - 1)} aria-label="Previous banner" className={control}><BackIcon className="h-4 w-4" /></button>
          {slides.map((s, i) => (
            <button key={s.id} type="button" onClick={() => go(i)} aria-label={`Banner ${i + 1}`} aria-current={i === at} className="px-1.5 py-3">
              <span className={`block h-1.5 rounded-full transition-all ${i === at ? "w-8 bg-[var(--shop-primary)]" : "w-3 bg-current/25"}`} />
            </button>
          ))}
          <button type="button" onClick={() => go(at + 1)} aria-label="Next banner" className={control}><ArrowIcon className="h-4 w-4" /></button>
          {!still && (
            <button type="button" onClick={() => setStopped(!stopped)} aria-label={stopped ? "Play banners" : "Pause banners"} className={control}>
              <svg viewBox="0 0 8 8" aria-hidden className="h-2.5 w-2.5 fill-current"><path d={stopped ? "M1 0l7 4-7 4z" : "M1 0h2v8H1zM5 0h2v8H5z"} /></svg>
            </button>
          )}
        </div>
      )}
    </section>
    </div>
  );
}
