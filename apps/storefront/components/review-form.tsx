"use client";

import { useState } from "react";
import { PostForm } from "./post-form";

const words = ["", "Poor", "Not great", "Fine", "Good", "Loved it"];

/** Stars to tap, and a few words if they like. */
export function ReviewForm({ orderId, productId, title }: { orderId: string; productId: string; title: string }) {
  const [rating, setRating] = useState(0);
  return (
    <PostForm action="/order/review" submit="Send review" className="grid gap-3" hidden={{ orderId, productId }}
      fields={rating ? [{ name: "text", label: "Tell others about it", rows: 3, maxLength: 1000, optional: true }] : []}>
      <fieldset className="order-first">
        <legend className="mb-1 break-words font-semibold">{title}</legend>
        <span className="flex flex-wrap items-center">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer rounded has-focus-visible:outline-2">
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" />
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
