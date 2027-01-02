import { formatPaise } from "@fashionos/core";
import { Badge, Table } from "@fashionos/ui";
import Link from "next/link";
import { updateStatusAction } from "@/app/order-actions";
import { actionLabels, formatDate, nextStatuses, orderLabel, paidQuestion, returnLabels, statusTones, type statusLabels } from "@/lib/order-labels";
import { ActionForm } from "./action-form";

interface Order {
  id: string;
  number: number;
  status: keyof typeof statusLabels;
  returnStatus: string;
  paymentRef: string;
  paymentMethod: string;
  paidAt: Date | null;
  refundRef: string;
  totalPaise: number;
  createdAt: Date;
  shippingAddress: unknown;
}

/** Each row can move its order to the next step without opening it. */
export function OrdersTable({ slug, orders }: { slug: string; orders: Order[] }) {
  return (
    <Table amounts={4} head={["Order", "Customer", "Placed", "Status", "Total", <span key="a" className="sr-only">Next step</span>]}>
      {orders.map((o) => {
        const next = nextStatuses(o).find((s) => s !== "CANCELLED");
        return (
          <tr key={o.id} className="hover:bg-stone-50">
            <td><Link href={`/${slug}/orders/${o.id}`} className="inline-block py-1 font-semibold text-brand-700 hover:underline">#{o.number}</Link></td>
            <td>{(o.shippingAddress as Record<string, string>).name}</td>
            <td className="whitespace-nowrap text-stone-500">{formatDate(o.createdAt)}</td>
            <td><Badge tone={returnLabels[o.returnStatus] ? "amber" : statusTones[o.status]}>{orderLabel(o)}</Badge></td>
            <td className="text-right font-medium tabular-nums">{formatPaise(o.totalPaise)}</td>
            <td className="whitespace-nowrap text-right">
              {next && <ActionForm key={o.status} action={updateStatusAction.bind(null, slug, o.id, next)} submit={actionLabels[next as keyof typeof actionLabels]} variant="secondary" quiet
                confirm={next === "CONFIRMED" ? paidQuestion(o.number, formatPaise(o.totalPaise)) : undefined} />}
            </td>
          </tr>
        );
      })}
    </Table>
  );
}
