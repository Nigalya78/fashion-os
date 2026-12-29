import { formatPaise } from "@fashionos/core";
import { Badge, Table } from "@fashionos/ui";
import Link from "next/link";
import { date } from "@/lib/format";

const tones = { ACTIVE: "green", READ_ONLY: "amber", PAUSED: "red" } as const;
export const statusLabels = { ACTIVE: "Active", READ_ONLY: "Read-only", PAUSED: "Paused" } as const;

export function StatusBadge({ status }: { status: keyof typeof tones }) {
  return <Badge tone={tones[status]}>{statusLabels[status]}</Badge>;
}

export interface ShopRow {
  id: string;
  name: string;
  slug: string;
  status: keyof typeof tones;
  createdAt: Date;
  plan: { name: string; pricePaise: number };
}

export function ShopTable({ shops }: { shops: ShopRow[] }) {
  return (
    <Table head={["Shop", "Plan", "Status", "Created", <span key="p" className="block text-right">Monthly</span>]}>
      {shops.map((shop) => (
        <tr key={shop.id} className="hover:bg-stone-50">
          <td>
            <Link href={`/shops/${shop.id}`} className="font-semibold text-brand-700 hover:underline">{shop.name}</Link>
            <span className="block text-stone-500">{shop.slug}</span>
          </td>
          <td>{shop.plan.name}</td>
          <td><StatusBadge status={shop.status} /></td>
          <td className="whitespace-nowrap text-stone-500">{date(shop.createdAt)}</td>
          <td className="text-right tabular-nums">{formatPaise(shop.plan.pricePaise)}</td>
        </tr>
      ))}
    </Table>
  );
}
