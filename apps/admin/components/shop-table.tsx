import { feeState, formatPaise, monthlyPrice, type FeeState } from "@fashionos/core";
import { Badge, Table } from "@fashionos/ui";
import Link from "next/link";
import { date } from "@/lib/format";

const tones = { ACTIVE: "green", READ_ONLY: "amber", PAUSED: "red" } as const;
export const statusLabels = { ACTIVE: "Active", READ_ONLY: "Read-only", PAUSED: "Paused" } as const;

export function StatusBadge({ status, waiting }: { status: keyof typeof tones; /** Closed until the first payment. */ waiting?: boolean }) {
  if (waiting) return <Badge tone="amber">Waiting to pay</Badge>;
  return <Badge tone={tones[status]}>{statusLabels[status]}</Badge>;
}

const fees = { new: ["neutral", "Not paid yet"], paid: ["green", "Paid"], soon: ["amber", "Ends this week"], late: ["red", "Overdue"] } as const;
export const feeLabels = Object.fromEntries(Object.entries(fees).map(([state, [, label]]) => [state, label])) as Record<FeeState, string>;

export function FeeBadge({ state }: { state: FeeState }) {
  return <Badge tone={fees[state][0]}>{fees[state][1]}</Badge>;
}

export interface ShopRow {
  id: string;
  name: string;
  slug: string;
  status: keyof typeof tones;
  opensOnPayment: boolean;
  createdAt: Date;
  paidUntil: Date | null;
  planOverrides: unknown;
  plan: { name: string; pricePaise: number };
}

export function ShopTable({ shops }: { shops: ShopRow[] }) {
  return (
    <Table head={["Shop", "Plan", "Status", "Created", "Fee", <span key="n" className="block text-right">Monthly</span>]}>
      {shops.map((shop) => (
        <tr key={shop.id} className="hover:bg-stone-50">
          <td>
            <Link href={`/shops/${shop.id}`} className="inline-block py-1 font-semibold text-brand-700 hover:underline">{shop.name}</Link>
            <span className="block text-stone-500">{shop.slug}</span>
          </td>
          <td>{shop.plan.name}</td>
          <td><StatusBadge status={shop.status} waiting={shop.opensOnPayment} /></td>
          <td className="whitespace-nowrap text-stone-500">{date(shop.createdAt)}</td>
          <td><FeeBadge state={feeState(shop.paidUntil)} /></td>
          <td className="text-right tabular-nums">{formatPaise(monthlyPrice(shop))}</td>
        </tr>
      ))}
    </Table>
  );
}
