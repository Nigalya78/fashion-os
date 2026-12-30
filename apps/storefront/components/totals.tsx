import { formatPaise } from "@fashionos/core";

export function Totals({ subtotalPaise, discountPaise = 0, shippingPaise, totalPaise }: {
  subtotalPaise: number; discountPaise?: number; shippingPaise: number; totalPaise: number;
}) {
  return (
    <dl className="space-y-2 text-sm tabular-nums">
      <div className="flex justify-between"><dt className="opacity-70">Items</dt><dd>{formatPaise(subtotalPaise)}</dd></div>
      {discountPaise > 0 && <div className="flex justify-between text-emerald-700"><dt>Discount</dt><dd>-{formatPaise(discountPaise)}</dd></div>}
      <div className="flex justify-between"><dt className="opacity-70">Delivery</dt><dd>{shippingPaise ? formatPaise(shippingPaise) : "Free"}</dd></div>
      <div className="flex justify-between border-t border-current/10 pt-3 text-lg font-semibold"><dt>Total</dt><dd>{formatPaise(totalPaise)}</dd></div>
    </dl>
  );
}
