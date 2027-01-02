"use client";

import { useState } from "react";
import { PostForm } from "./post-form";

const words = ["", "Poor", "Not great", "Fine", "Good", "Loved it"];

interface Product { productId: string; title: string }

/** One form for each product still to review. The thank-you stays when the last form has gone. */
export function ReviewForms({ orderId, products }: { orderId: string; products: Product[] }) {
  const [sent, setSent] = useState<string[]>([]);
  const left = products.filter((p) => !sent.includes(p.productId));
  if (!left.length && !sent.length) return null;
  return (
    <section id="review" className="print:hidden shop-panel mt-6 text-left text-stone-900">
      <h2 className="mb-4 font-semibold">How was it?</h2>
      {/* Always there, so a screen reader announces the words when they arrive. */}
      <div role="status">
        {sent.length > 0 && <p className={`rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-900 ${left.length ? "mb-6" : ""}`}>Thank you! The shop will check your review and then show it.</p>}
      </div>
      {left.length > 0 && <ul className="space-y-6">{left.map((p) => <li key={p.productId}><ReviewForm orderId={orderId} {...p} onSaved={() => setSent((all) => [...all, p.productId])} /></li>)}</ul>}
    </section>
  );
}

/** Stars to tap, and a few words if they like. */
function ReviewForm({ orderId, productId, title, onSaved }: Product & { orderId: string; onSaved: () => void }) {
  const [rating, setRating] = useState(0);
  return (
    <PostForm action="/order/review" submit="Send review" className="grid gap-3" hidden={{ orderId, productId }} onSaved={onSaved}
      fields={rating ? [{ name: "text", label: "Tell others about it", rows: 3, maxLength: 1000, optional: true }] : []}>
      <fieldset className="order-first">
        <legend className="mb-1 break-words font-semibold">{title}</legend>
        <span className="flex flex-wrap items-center">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer rounded has-focus-visible:outline-2">
              <input type="radio" name="rating" required value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" />
              <span aria-hidden className={`block px-1 text-3xl leading-none ${n <= rating ? "text-amber-500" : "text-stone-300"}`}>★</span>
              <span className="sr-only">{n} {n === 1 ? "star" : "stars"}</span>
            </label>
          ))}
          <span className="ml-2 text-sm text-stone-500">{words[rating]}</span>
        </span>
      </fieldset>
    </PostForm>
  );
}
