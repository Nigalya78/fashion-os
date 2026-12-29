import { formatPaise } from "@fashionos/core";

export function Totals({ subtotalPaise, shippingPaise, totalPaise }: { subtotalPaise: number; shippingPaise: number; totalPaise: number }) {
  return (
    <dl className="space-y-2 text-sm tabular-nums">
      <div className="flex justify-between"><dt className="opacity-70">Items</dt><dd>{formatPaise(subtotalPaise)}</dd></div>
      <div className="flex justify-between"><dt className="opacity-70">Delivery</dt><dd>{shippingPaise ? formatPaise(shippingPaise) : "Free"}</dd></div>
      <div className="flex justify-between border-t border-current/10 pt-3 text-lg font-semibold"><dt>Total</dt><dd>{formatPaise(totalPaise)}</dd></div>
    </dl>
  );
}
