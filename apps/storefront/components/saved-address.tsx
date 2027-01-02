"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { PostForm } from "./post-form";

type Address = Record<string, string | undefined>;

/** The address once there is one, and the form only to add or change it. */
export function SavedAddress({ saved, suggested }: { saved: Address; suggested: Address }) {
  const router = useRouter();
  const [address, setAddress] = useState(saved);
  // The page was loaded again with another address, for example one saved in another tab.
  const fresh = JSON.stringify(saved);
  const [seen, setSeen] = useState(fresh);
  if (seen !== fresh) {
    setSeen(fresh);
    setAddress(saved);
  }
  // Each opening of the form has its own number, and 0 means closed.
  const [form, setForm] = useState(saved.address ? 0 : 1);
  const openings = useRef(1);
  const [done, setDone] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const button = "rounded-[var(--shop-button-radius)] border border-stone-300 px-4 py-2 text-sm font-semibold hover:border-[var(--shop-primary)]";

  if (!form) {
    return (
      <div ref={card} tabIndex={-1} className="outline-none">
        {done && <p role="status" className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-900">Address saved. We will fill it in when you order.</p>}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <p className="min-w-0 break-words text-sm leading-relaxed text-stone-600">
            <span className="font-semibold text-stone-900">{address.name}</span><br />{address.address}<br />
            {[address.city, address.state, address.pincode].filter(Boolean).join(", ")}<br />{address.phone}
          </p>
          <button type="button" onClick={() => { setDone(false); setForm(++openings.current); }} className={button}>Change address</button>
        </div>
      </div>
    );
  }
  const from = { ...suggested, ...address };
  return (
    <>
      <PostForm action="/account/address" submit="Save address" className="grid gap-4 sm:grid-cols-2"
        onSaved={(sent) => {
          setAddress(Object.fromEntries(sent) as Address);
          setDone(true);
          // A slow save must not close a form that was opened after it.
          setForm((open) => (open === form ? 0 : open));
          // Coming back to this page later must show the new address too.
          router.refresh();
          // The form was taller, so the saved address may now be above the screen.
          requestAnimationFrame(() => card.current?.scrollIntoView({ block: "center" }));
        }}
        fields={[
          { name: "name", label: "Full name", value: from.name, autoComplete: "name", maxLength: 80 },
          { name: "phone", label: "Mobile number", type: "tel", value: from.phone, inputMode: "numeric", autoComplete: "tel", maxLength: 16 },
          { name: "address", label: "House, street and area", value: from.address, autoComplete: "street-address", maxLength: 300, wide: true },
          { name: "city", label: "City or town", value: from.city, autoComplete: "address-level2", maxLength: 80 },
          { name: "state", label: "State", value: from.state ?? "Tamil Nadu", autoComplete: "address-level1", maxLength: 60 },
          { name: "pincode", label: "Pincode", value: from.pincode, inputMode: "numeric", autoComplete: "postal-code", maxLength: 6 },
        ]} />
      {address.address && <button type="button" onClick={() => setForm(0)} className={`${button} mt-3`}>Keep the current address</button>}
    </>
  );
}
