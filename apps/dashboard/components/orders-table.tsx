import { formatPaise, NEXT_STATUSES } from "@fashionos/core";
import { Badge, Table } from "@fashionos/ui";
import Link from "next/link";
import { updateStatusAction } from "@/app/order-actions";
import { actionLabels, formatDate, statusLabels, statusTones } from "@/lib/order-labels";
import { ActionForm } from "./action-form";

interface Order {
  id: string;
  number: number;
  status: keyof typeof statusLabels;
  totalPaise: number;
  createdAt: Date;
  shippingAddress: unknown;
}

/** Each row can move its order to the next step without opening it. */
export function OrdersTable({ slug, orders }: { slug: string; orders: Order[] }) {
  return (
    <Table className="max-sm:[&_td]:!px-3 max-sm:[&_th]:!px-3 max-sm:[&_th:nth-child(2)]:hidden max-sm:[&_th:nth-child(3)]:hidden" head={["Order", "Customer", "Placed", "Status", <span key="t" className="block text-right">Total</span>, <span key="a" className="sr-only">Next step</span>]}>
      {orders.map((o) => {
        const next = NEXT_STATUSES[o.status].find((s) => s !== "CANCELLED");
        return (
          <tr key={o.id} className="hover:bg-stone-50">
            <td><Link href={`/${slug}/orders/${o.id}`} className="font-semibold text-brand-700 hover:underline">#{o.number}</Link></td>
            <td className="max-sm:hidden">{(o.shippingAddress as Record<string, string>).name}</td>
            <td className="whitespace-nowrap text-stone-500 max-sm:hidden">{formatDate(o.createdAt)}</td>
            <td><Badge tone={statusTones[o.status]}>{statusLabels[o.status]}</Badge></td>
            <td className="text-right font-medium tabular-nums">{formatPaise(o.totalPaise)}</td>
            <td className="whitespace-nowrap text-right">
              {next && <ActionForm key={o.status} action={updateStatusAction.bind(null, slug, o.id, next)} submit={actionLabels[next as keyof typeof actionLabels]} variant="secondary" quiet />}
            </td>
          </tr>
        );
      })}
    </Table>
  );
}
