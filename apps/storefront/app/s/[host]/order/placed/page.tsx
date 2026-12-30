import { formatPaise, getOrder, parseProfile, whatsappUrl } from "@fashionos/core";
import { CheckIcon } from "@fashionos/ui";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Totals } from "@/components/totals";
import { getStore } from "@/lib/store";

const steps = [["CONFIRMED", "Ordered"], ["PACKED", "Packed"], ["SHIPPED", "On the way"], ["DELIVERED", "Delivered"]] as const;

export const metadata: Metadata = { title: "Your order" };

export default async function OrderPage({ params, searchParams }: {
  params: Promise<{ host: string }>; searchParams: Promise<{ kept?: string }>;
}) {
  const store = await getStore((await params).host);
  const id = (await cookies()).get("last_order")?.value;
  const order = id ? await getOrder(store.id, id) : null;
  if (!order) notFound();
  const reached = steps.findIndex(([status]) => status === order.status);
  const cancelled = order.status === "CANCELLED";
  const { whatsapp } = parseProfile(store.profile);
  const { kept } = await searchParams;

  return (
    <section className="mx-auto max-w-xl text-center">
      {!cancelled && (
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[var(--shop-primary)] text-white">
          <CheckIcon className="h-8 w-8" />
        </span>
      )}
      <h1 className="shop-heading mt-6 text-3xl font-semibold">Order #{order.number} {cancelled ? "was cancelled" : order.status === "CONFIRMED" ? "placed" : steps[reached]?.[1].toLowerCase()}</h1>
      {!cancelled && order.status !== "DELIVERED" && <p className="mt-3 opacity-80">Pay {formatPaise(order.totalPaise)} in cash when it arrives.</p>}
      {kept && (
        <p role="status" className="mt-4 rounded-lg bg-amber-100 px-4 py-3 text-sm font-medium text-amber-900">
          This order was already placed with the delivery details you sent first. To change them, contact the shop.
        </p>
      )}
      <p className="mt-1 text-sm opacity-60">Keep the order number. You can check on it under “Track order”.</p>
      {!cancelled && (
        <ol aria-label="Progress" className="mt-8 grid grid-cols-4 gap-2 text-xs font-medium sm:text-sm">
          {steps.map(([status, label], i) => (
            <li key={status} aria-current={i === reached ? "step" : undefined}
              className={`border-t-4 pt-2 ${i <= reached ? "border-[var(--shop-primary)]" : "border-current/15 opacity-50"}`}>{label}</li>
          ))}
        </ol>
      )}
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
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/shop" className="shop-button">Continue shopping</Link>
        {whatsapp && <a href={whatsappUrl(whatsapp, `Hello, this is about my order #${order.number}.`)} target="_blank" rel="noreferrer"
          className="shop-button !bg-emerald-700">Message the shop</a>}
      </div>
    </section>
  );
}
