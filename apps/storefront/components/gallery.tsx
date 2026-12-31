"use client";

import { photoShows } from "@fashionos/core/checkout-rules";
import { ArrowIcon, BackIcon, CloseIcon } from "@fashionos/ui";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

interface Shot { id: string; small: string; large: string; variants: string[] }
type Choice = { colour: string; extra: string };

const round = "flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-stone-800 shadow hover:bg-white disabled:opacity-30";

/**
 * The photos of whichever variant is chosen, plus those that show every variant.
 * Swipe or pick a thumbnail; tap a photo to see it full screen and zoom in.
 */
export function Gallery({ shots, title, initial }: { shots: Shot[]; title: string; initial: Choice }) {
  const [choice, setChoice] = useState(initial);
  const [at, setAt] = useState(0);
  const [big, setBig] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const track = useRef<HTMLUListElement>(null);
  const viewer = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const change = (event: Event) => {
      const { colour, extra } = (event as CustomEvent<Choice>).detail;
      setChoice({ colour, extra });
      setAt(0);
    };
    window.addEventListener("variantchange", change);
    return () => window.removeEventListener("variantchange", change);
  }, []);
  // After the photos are in their new order; before that, the browser would keep the old photo in view.
  useLayoutEffect(() => { track.current?.scrollTo({ left: 0, behavior: "instant" }); }, [choice]);

  useEffect(() => {
    if (big) viewer.current?.showModal();
    else viewer.current?.close();
  }, [big]);

  // Photos ticked for this variant come first.
  const matching = shots.filter((s) => photoShows(s.variants, choice)).sort((a, b) => b.variants.length - a.variants.length);
  const list = matching.length ? matching : shots;
  const index = Math.min(at, list.length - 1);
  const show = (i: number, smooth = true) => {
    setAt(i);
    setZoomed(false);
    track.current?.scrollTo({ left: i * track.current.clientWidth, behavior: smooth ? "smooth" : "auto" });
  };

  return (
    <div className="flex flex-col gap-3 lg:flex-row-reverse lg:items-start">
      <div className="relative min-w-0 flex-1">
        <div className="pd-photo shop-card overflow-hidden bg-white">
        <ul ref={track} aria-label="Photos" onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
          className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]">
          {list.map((s, i) => (
            <li key={s.id} className="w-full flex-none snap-start">
              <button type="button" onClick={() => setBig(true)} aria-label={`Enlarge photo ${i + 1}`} inert={i !== index} className="block w-full cursor-zoom-in">
                <img src={s.large} alt={i ? "" : title} loading={i ? "lazy" : "eager"} className="aspect-[4/5] w-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
        </div>
        {list.length > 1 && <p aria-hidden className="absolute bottom-3 right-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white">{index + 1} / {list.length}</p>}
      </div>
      {list.length > 1 && (
        <ul className="flex flex-none gap-2 overflow-x-auto pb-1 lg:max-h-[36rem] lg:w-20 lg:flex-col lg:overflow-y-auto lg:pb-0">
          {list.map((s, i) => (
            <li key={s.id} className="flex-none">
              <button type="button" onClick={() => show(i)} aria-label={`Show photo ${i + 1}`} aria-current={i === index}
                className={`block overflow-hidden rounded-lg border-2 ${i === index ? "border-[var(--shop-primary)]" : "border-transparent"}`}>
                <img src={s.small} alt="" className="h-20 w-16 object-cover lg:h-24 lg:w-full" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <dialog ref={viewer} aria-label={`Photos of ${title}`} onClose={() => { setBig(false); setZoomed(false); }}
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-black/95 p-0">
        {big && (
          <>
            <div className="h-full w-full overflow-auto">
              <button type="button" onClick={() => setZoomed(!zoomed)} aria-label={zoomed ? "Zoom out" : "Zoom in"}
                className={zoomed ? "block w-[220%] cursor-zoom-out md:w-[160%]" : "flex h-full w-full cursor-zoom-in items-center justify-center p-4"}>
                <img src={list[index]!.large} alt={title} className={zoomed ? "w-full" : "max-h-full max-w-full object-contain"} />
              </button>
            </div>
            <button type="button" onClick={() => setBig(false)} aria-label="Close" className={`${round} fixed right-4 top-4`}><CloseIcon /></button>
            {list.length > 1 && (
              <div className="fixed inset-x-0 bottom-4 flex items-center justify-center gap-4">
                <button type="button" onClick={() => show(index - 1, false)} disabled={index === 0} aria-label="Previous photo" className={round}><BackIcon className="h-4 w-4" /></button>
                <span className="text-sm text-white">{index + 1} / {list.length}</span>
                <button type="button" onClick={() => show(index + 1, false)} disabled={index === list.length - 1} aria-label="Next photo" className={round}><ArrowIcon className="h-4 w-4" /></button>
              </div>
            )}
          </>
        )}
      </dialog>
    </div>
  );
}
