import { getDb, withStore } from "@fashionos/db";
import { photoMbUsed } from "./photos";
import { getLimits, showMb, type PlanSource } from "./plans";

// How much of a plan a shop has used, so that a seller hears about a limit before they run into it.

/** From here on the seller is told. */
export const NEARLY_FULL = 0.8;

export interface Usage { key: "products" | "categories" | "photoMb" | "staffLogins"; label: string; used: number; max: number; /** 0 to 1, or more. */ part: number; text: string }

/** Only what the plan limits, the fullest first. Counted in the same way as where each limit is checked. */
export async function planUsage(store: PlanSource & { id: string }): Promise<Usage[]> {
  const limits = getLimits(store);
  const [[products, categories], photoMb, members, invites] = await Promise.all([
    withStore(store.id, async (tx) => [await tx.product.count({ where: { status: { not: "ARCHIVED" } } }), await tx.category.count()] as const),
    photoMbUsed(store.id),
    getDb().membership.count({ where: { storeId: store.id, role: { not: "OWNER" } } }),
    getDb().invite.count({ where: { storeId: store.id, expiresAt: { gt: new Date() } } }),
  ]);
  const rows = [["products", "Products", products], ["photoMb", "Photos", photoMb], ["categories", "Categories", categories], ["staffLogins", "Staff logins", members + invites]] as const;
  return rows.filter(([key]) => limits[key] > 0).map(([key, label, used]) => {
    const max = limits[key];
    const show = (n: number) => (key === "photoMb" ? showMb(n) : n.toLocaleString("en-IN"));
    return { key, label, used, max, part: used / max, text: `${show(used)} of ${show(max)}` };
  }).sort((a, b) => b.part - a.part);
}
