import { formatPaise, getOrder, NEXT_STATUSES, whatsappUrl } from "@fashionos/core";
import { BackIcon, Badge, buttonClasses, Card, CheckIcon, PageHeader } from "@fashionos/ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import { updateStatusAction } from "@/app/order-actions";
import { ActionForm } from "@/components/action-form";
import { PrintButton } from "@/components/print-button";
import { actionLabels, formatDate, statusLabels, statusTones } from "@/lib/order-labels";
import { requireShopPage } from "@/lib/shop";

const steps = ["CONFIRMED", "PACKED", "SHIPPED", "DELIVERED"] as const;

export default async function OrderDetail({ params }: { params: Promise<{ storeSlug: string; orderId: string }> }) {
  const store = await requireShopPage(params);
  const order = await getOrder(store.id, (await params).orderId);
  if (!order) notFound();
  const to = order.shippingAddress as Record<string, string>;
  const reached = steps.findIndex((s) => s === order.status);

  return (
    <>
      <Link href={`/${store.slug}/orders`} className="inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-900">
        <BackIcon className="h-4 w-4" /> Orders
      </Link>
      <PageHeader title={`Order #${order.number}`} description={formatDate(order.createdAt)}
        actions={<>
          <a href={whatsappUrl(to.phone!, `Hello ${to.name}, your order #${order.number} from ${store.name} (${formatPaise(order.totalPaise)}) is ${statusLabels[order.status].toLowerCase()}.`)}
            target="_blank" rel="noreferrer" className={buttonClasses("secondary", "print:hidden")}>Message on WhatsApp</a>
          <span className="print:hidden"><PrintButton /></span>
          {NEXT_STATUSES[order.status].map((next) => (
            <ActionForm className="print:hidden" key={next} action={updateStatusAction.bind(null, store.slug, order.id, next)}
              submit={actionLabels[next as keyof typeof actionLabels]} variant={next === "CANCELLED" ? "danger" : "primary"}
              confirm={next === "CANCELLED" ? "Cancel this order? The items go back into stock." : undefined} />
          ))}
        </>} />

      {reached >= 0 ? (
        <ol aria-label="Progress" className="grid grid-cols-4 gap-2">
          {steps.map((step, i) => (
            <li key={step} aria-current={i === reached ? "step" : undefined}
              className={`border-t-4 pt-2 text-sm font-medium ${i <= reached ? "border-brand-600 text-stone-900" : "border-stone-200 text-stone-400"}`}>
              <span className="flex items-center gap-1">{i <= reached && <CheckIcon className="h-4 w-4 text-brand-600" />}{statusLabels[step]}</span>
            </li>
          ))}
        </ol>
      ) : <Badge tone={statusTones[order.status]}>{statusLabels[order.status]}</Badge>}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <Card title="Items" flush>
          <ul className="divide-y divide-stone-100">
            {order.items.map((i) => (
              <li key={i.id} className="flex justify-between gap-4 px-5 py-4 text-sm">
                <span>
                  <span className="block font-medium">{i.title}</span>
                  <span className="text-stone-500">{[i.variantLabel, `${i.quantity} × ${formatPaise(i.unitPricePaise)}`].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="font-medium tabular-nums">{formatPaise(i.unitPricePaise * i.quantity)}</span>
              </li>
            ))}
          </ul>
          <dl className="space-y-1.5 border-t border-stone-200 bg-stone-50 px-5 py-4 text-sm">
            <div className="flex justify-between"><dt className="text-stone-500">Items</dt><dd className="tabular-nums">{formatPaise(order.subtotalPaise)}</dd></div>
            {order.discountPaise > 0 && <div className="flex justify-between text-emerald-700"><dt>Discount</dt><dd className="tabular-nums">-{formatPaise(order.discountPaise)}</dd></div>}
            <div className="flex justify-between"><dt className="text-stone-500">Delivery</dt><dd className="tabular-nums">{formatPaise(order.shippingPaise)}</dd></div>
            <div className="flex justify-between text-base font-semibold"><dt>Collect in cash</dt><dd className="tabular-nums">{formatPaise(order.totalPaise)}</dd></div>
          </dl>
        </Card>
        <Card title="Deliver to">
          <address className="space-y-1 text-sm not-italic text-stone-600">
            <p className="font-semibold text-stone-900">{to.name}</p>
            <p>{to.address}</p>
            <p>{to.city}, {to.state} {to.pincode}</p>
            <p className="pt-2"><a href={`tel:${to.phone}`} className="font-semibold text-brand-700 hover:underline">{to.phone}</a></p>
          </address>
        </Card>
      </div>
    </>
  );
}
