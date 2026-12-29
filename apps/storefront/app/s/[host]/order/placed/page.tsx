import { formatPaise, getOrder } from "@fashionos/core";
import { CheckIcon } from "@fashionos/ui";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Totals } from "@/components/totals";
import { getStore } from "@/lib/store";

export default async function OrderPlaced({ params }: { params: Promise<{ host: string }> }) {
  const store = await getStore((await params).host);
  const id = (await cookies()).get("last_order")?.value;
  const order = id ? await getOrder(store.id, id) : null;
  if (!order) notFound();

  return (
    <section className="mx-auto max-w-xl text-center">
      <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[var(--shop-primary)] text-white">
        <CheckIcon className="h-8 w-8" />
      </span>
      <h1 className="shop-heading mt-6 text-3xl font-semibold">Order #{order.number} placed</h1>
      <p className="mt-3 opacity-80">Thank you. Pay {formatPaise(order.totalPaise)} in cash when it arrives.</p>
      <div className="shop-panel mt-8 text-left text-stone-900">
        <ul className="mb-4 divide-y divide-stone-200 border-b border-stone-200 text-sm">
          {order.items.map((item) => (
            <li key={item.id} className="flex justify-between gap-3 py-3">
              <span>{item.title} {item.variantLabel && `(${item.variantLabel})`} × {item.quantity}</span>
              <span className="tabular-nums">{formatPaise(item.unitPricePaise * item.quantity)}</span>
            </li>
          ))}
        </ul>
        <Totals {...order} />
      </div>
      <Link href="/" className="shop-button mt-8">Continue shopping</Link>
    </section>
  );
}
