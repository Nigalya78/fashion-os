import type { productReviews } from "@fashionos/core";
import { Stars } from "./stars";

type Props = Awaited<ReturnType<typeof productReviews>>;

const date = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" });

/** What people who bought it say. */
export function Reviews({ reviews, count, average }: Props) {
  return (
    <section id="reviews" className="mt-16 scroll-mt-32">
      <p className="shop-eyebrow">From people who bought it</p>
      <h2 className="shop-heading shop-title mb-4">Reviews</h2>
      {count === 0 ? (
        <p className="opacity-70">No reviews yet. You can write one from your order page once it is delivered.</p>
      ) : (
        <>
          <p className="mb-6 flex flex-wrap items-center gap-3"><strong className="text-3xl tabular-nums">{average}</strong><Stars value={average} className="text-xl" /><span className="text-sm opacity-70">{count} {count === 1 ? "review" : "reviews"}</span></p>
          <ul className="grid gap-4 md:grid-cols-2">
            {reviews.map((r) => (
              <li key={r.id} className="shop-panel !py-5 text-stone-900">
                <Stars value={r.rating} />
                {r.text && <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed">{r.text}</p>}
                <p className="mt-3 text-xs text-stone-500"><strong className="text-stone-800">{r.name}</strong> · Bought here · {date(r.createdAt)}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
