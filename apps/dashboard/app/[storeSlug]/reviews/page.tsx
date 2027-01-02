import { listReviews } from "@fashionos/core";
import { Card, EmptyState, PageHeader, StoreIcon } from "@fashionos/ui";
import Link from "next/link";
import { setReviewAction } from "@/app/shop-actions";
import { ActionForm } from "@/components/action-form";
import { Pages } from "@/components/pages";
import { formatDate } from "@/lib/order-labels";
import { requireShopPage } from "@/lib/shop";

const tabs = [["", "To check"], ["published", "Shown in shop"], ["hidden", "Hidden"]] as const;
const statuses = { "": "PENDING", published: "PUBLISHED", hidden: "HIDDEN" } as const;

export default async function Reviews({ params, searchParams }: { params: Promise<{ storeSlug: string }>; searchParams: Promise<{ show?: string; cursor?: string }> }) {
  const store = await requireShopPage(params);
  const query = await searchParams;
  const cursor = typeof query.cursor === "string" ? query.cursor : undefined;
  const asked = query.show ?? "";
  const show = asked === "published" || asked === "hidden" ? asked : "";
  const { rows: reviews, next } = await listReviews(store.id, statuses[show], cursor);
  return (
    <>
      <PageHeader title="Reviews" description="Only people who received an order can write one. Shoppers see it after you approve it." />
      <nav aria-label="Reviews" className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
        {tabs.map(([value, label]) => (
          <Link key={label} href={value ? `?show=${value}` : "?"} aria-current={show === value ? "page" : undefined}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${show === value ? "bg-brand-600 text-white" : "text-stone-600 hover:bg-stone-100"}`}>{label}</Link>
        ))}
      </nav>
      <Card flush>
        {reviews.length === 0 ? <EmptyState icon={<StoreIcon />} title="Nothing here">{show ? "Try another tab." : "New reviews wait here for you."}</EmptyState> : (
          <ul className="divide-y divide-stone-100">
            {reviews.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-4 px-5 py-4">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="text-amber-500" role="img" aria-label={`${r.rating} out of 5 stars`}>{"★".repeat(r.rating)}<span className="text-stone-300">{"★".repeat(5 - r.rating)}</span></p>
                  <p className="mt-1 font-semibold">{r.product.title}</p>
                  {r.text && <p className="mt-1 whitespace-pre-line break-words text-sm text-stone-600">{r.text}</p>}
                  <p className="mt-2 text-xs text-stone-500">{r.name} · {formatDate(r.createdAt)} · <Link href={`/${store.slug}/orders/${r.orderId}`} className="text-brand-700 hover:underline">See the order</Link></p>
                </div>
                <div className="flex gap-2">
                  {r.status !== "PUBLISHED" && <ActionForm action={setReviewAction.bind(null, store.slug, r.id, "PUBLISHED")} submit="Show in shop" quiet />}
                  {r.status !== "HIDDEN" && <ActionForm action={setReviewAction.bind(null, store.slug, r.id, "HIDDEN")} submit="Hide" variant="secondary" quiet />}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Pages show={show} cursor={cursor} next={next} />
    </>
  );
}
