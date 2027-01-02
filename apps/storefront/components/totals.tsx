import { formatPaise } from "@fashionos/core/money";

/** `shippingPaise` is null until a pincode decides it; `unknown` says what to show meanwhile. */
export function Totals({ subtotalPaise, discountPaise = 0, shippingPaise, totalPaise, unknown = "Depends on your pincode" }: {
  subtotalPaise: number; discountPaise?: number; shippingPaise: number | null; totalPaise: number; unknown?: string;
}) {
  return (
    <dl className="space-y-2 text-sm tabular-nums">
      <div className="flex justify-between"><dt className="opacity-70">Items</dt><dd>{formatPaise(subtotalPaise)}</dd></div>
      {discountPaise > 0 && <div className="flex justify-between text-emerald-700"><dt>Discount</dt><dd>-{formatPaise(discountPaise)}</dd></div>}
      <div className="flex justify-between gap-4"><dt className="opacity-70">Delivery</dt><dd className="text-right">{shippingPaise === null ? unknown : shippingPaise ? formatPaise(shippingPaise) : "Free"}</dd></div>
      <div className="flex justify-between border-t border-current/10 pt-3 text-lg font-semibold"><dt>{shippingPaise === null ? "Total before delivery" : "Total"}</dt><dd>{formatPaise(totalPaise)}</dd></div>
    </dl>
  );
}
