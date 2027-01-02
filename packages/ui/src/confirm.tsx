"use client";

import { useEffect, useId, useRef, useState } from "react";
import { buttonClasses } from "./index";

interface Question {
  /** Up to the first question mark is the heading; the rest explains it. */
  text: string;
  /** What the button that goes ahead says. */
  yes: string;
  danger?: boolean;
}

interface Looks { panel?: string; yes?: string; no?: string }

/**
 * Asks before something that is hard to undo, in the app's own dialog.
 * Put `dialog` somewhere in the component, and wait for `ask` to answer.
 */
export function useConfirm(looks: Looks = {}) {
  const [asked, setAsked] = useState<(Question & { answer: (ok: boolean) => void }) | null>(null);
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { if (asked) ref.current?.showModal(); }, [asked]);

  const ask = (question: Question) => new Promise<boolean>((answer) => setAsked({ ...question, answer }));
  const finish = (ok: boolean) => {
    asked?.answer(ok); // only the first answer counts
    ref.current?.close(); // gives the keyboard back to the button that asked
    setAsked(null);
  };

  const [, heading = "", more = ""] = asked ? /^(.*?\?)\s+(.*)$/s.exec(asked.text) ?? ["", asked.text] : [];
  const button = "min-h-11 max-sm:w-full";
  const dialog = asked && (
    <dialog ref={ref} role="alertdialog" aria-labelledby={`${id}-h`} aria-describedby={more ? `${id}-p` : undefined} data-confirm
      onClose={() => finish(false)} onClick={(e) => e.target === e.currentTarget && finish(false)}
      className="m-auto w-[calc(100%-2rem)] max-w-md whitespace-normal bg-transparent p-0 text-left backdrop:bg-black/50 max-sm:mb-4">
      <div className={`p-6 text-stone-900 shadow-2xl ${looks.panel ?? "rounded-2xl bg-white"}`}>
        <h2 id={`${id}-h`} className="text-lg font-semibold [overflow-wrap:anywhere]">{heading}</h2>
        {more && <p id={`${id}-p`} className="mt-2 text-sm font-normal leading-relaxed text-stone-600">{more}</p>}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" autoFocus onClick={() => finish(false)} className={`${looks.no ?? buttonClasses("secondary")} ${button}`}>Go back</button>
          <button type="button" data-yes onClick={() => finish(true)}
            className={`${asked.danger ? buttonClasses("primary", "!bg-red-700 hover:!bg-red-800") : looks.yes ?? buttonClasses()} ${button}`}>{asked.yes}</button>
        </div>
      </div>
    </dialog>
  );
  return { ask, dialog };
}
