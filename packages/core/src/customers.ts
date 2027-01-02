import { withStore } from "@fashionos/db";
import { isId } from "./ids";

export const CUSTOMER_PAGE_SIZE = 30;

/** Shoppers who have ordered, newest first. Totals leave out cancelled orders. */
export async function listCustomers(storeId: string, { cursor, search }: { cursor?: string; search?: string } = {}) {
  const term = search?.trim().slice(0, 60);
  return withStore(storeId, async (tx) => {
    const rows = await tx.customer.findMany({
      where: term ? { OR: [{ name: { contains: term, mode: "insensitive" } }, { phone: { contains: term } }] } : {},
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: CUSTOMER_PAGE_SIZE + 1,
      ...(isId(cursor) && { cursor: { id: cursor }, skip: 1 }),
    });
    const page = rows.slice(0, CUSTOMER_PAGE_SIZE);
    const totals = await tx.order.groupBy({
      by: ["customerId"],
      where: { customerId: { in: page.map((c) => c.id) }, status: { notIn: ["CANCELLED", "PENDING_PAYMENT"] } },
      _count: true,
      _sum: { totalPaise: true },
    });
    const accounts = await tx.shopperAccount.findMany({ where: { phone: { in: page.map((c) => c.phone) } }, select: { phone: true } });
    const signedUp = new Set(accounts.map((a) => a.phone));
    const byId = new Map(totals.map((t) => [t.customerId, t]));
    return {
      customers: page.map((c) => ({ ...c, hasAccount: signedUp.has(c.phone), orders: byId.get(c.id)?._count ?? 0, spentPaise: byId.get(c.id)?._sum.totalPaise ?? 0 })),
      nextCursor: rows.length > CUSTOMER_PAGE_SIZE ? page.at(-1)!.id : null,
    };
  });
}

/** Shoppers with an account who have not ordered yet, so they are not customers. */
export function listNewAccounts(storeId: string, search = "") {
  const term = `%${search.trim().slice(0, 60).replace(/[\\%_]/g, "\\$&")}%`;
  return withStore(storeId, (tx) => tx.$queryRaw<{ id: string; name: string; phone: string }[]>`
    SELECT a.id, a.name, a.phone FROM "ShopperAccount" a
    WHERE a."storeId" = ${storeId} AND (a.name ILIKE ${term} OR a.phone LIKE ${term})
      AND NOT EXISTS (SELECT 1 FROM "Customer" c WHERE c."storeId" = a."storeId" AND c.phone = a.phone)
    ORDER BY a."createdAt" DESC, a.id LIMIT ${CUSTOMER_PAGE_SIZE}`);
}
