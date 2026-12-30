import { formatPaise, isId } from "@fashionos/core";
import { getDb, withStore } from "@fashionos/db";
import { Card, PageHeader, Stat, Table } from "@fashionos/ui";
import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/shop-table";
import { requirePlatformAdmin } from "@/lib/auth";
import { date } from "@/lib/format";

export default async function ShopDetail({ params }: { params: Promise<{ id: string }> }) {
  await requirePlatformAdmin();
  const { id } = await params;
  if (!isId(id)) notFound();
  const shop = await getDb().store.findUnique({
    where: { id },
    include: {
      plan: true,
      memberships: { include: { user: { select: { name: true, email: true } } }, orderBy: { createdAt: "asc" }, take: 200 },
      _count: { select: { memberships: true } },
    },
  });
  if (!shop) notFound();
  // Counts only: the admin panel does not show a shop's customers or orders.
  const [products, orders] = await withStore(shop.id, async (tx) => [await tx.product.count(), await tx.order.count()]);

  return (
    <>
      <PageHeader title={shop.name} description={`${shop.slug} · opened ${date(shop.createdAt)}`} actions={<StatusBadge status={shop.status} />} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Plan" value={shop.plan.name} detail={`${formatPaise(shop.plan.pricePaise)} a month`} />
        <Stat label="Products" value={products} />
        <Stat label="Orders" value={orders} />
      </div>
      <Card flush title="People" description={shop._count.memberships > shop.memberships.length
        ? `Showing the first ${shop.memberships.length} of ${shop._count.memberships}.` : undefined}>
        <Table head={["Name", "Email", "Role"]}>
          {shop.memberships.map((member) => (
            <tr key={member.id}>
              <td className="font-semibold">{member.user.name}</td>
              <td>{member.user.email}</td>
              <td className="capitalize">{member.role.toLowerCase()}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  );
}
