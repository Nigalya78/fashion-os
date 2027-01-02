import { RAISABLE, type Raisable } from "@fashionos/core";
import { getDb } from "@fashionos/db";
import { statusLabels } from "@/components/shop-table";
import { date } from "./format";

/** An audit entry in words. */
export function describe(action: string, data: unknown): string {
  const d = (data ?? {}) as Record<string, string | number>;
  const status = (value: unknown) => statusLabels[value as keyof typeof statusLabels] ?? String(value);
  if (action === "store.created") return `Shop opened on the ${d.plan} plan`;
  if (action === "store.status") return `Status: ${status(d.from)} to ${status(d.to)}${d.reason ? `. ${d.reason}` : ""}`;
  if (action === "store.plan") return `Plan: ${d.from} to ${d.to}`;
  if (action === "store.limits") {
    const set = Object.entries(d).filter(([, value]) => value !== "plan").map(([name, value]) => `${RAISABLE[name as Raisable] ?? name} ${value}`);
    return set.length ? `Extra room: ${set.join(", ")}` : "Limits back to what the plan allows";
  }
  if (action === "store.fee") return `${d.months} ${d.months === 1 ? "month" : "months"} added, ${d.amount}, paid until ${date(new Date(String(d.until)))}. ${d.note}`;
  if (action === "domain.connected") return `Own domain connected: ${d.domain}`;
  if (action === "domain.removed") return `Own domain removed: ${d.domain}`;
  if (action === "user.password_link") return `New password link for ${d.email}`;
  if (action === "store.appearance_changed") return "Shop appearance changed";
  if (action === "platform_admin.granted") return "Made a platform admin";
  return action;
}

/** Entries with the name of whoever did each one. */
export async function listActivity(where: { storeId?: string }, take: number, cursor?: string) {
  const db = getDb();
  const rows = await db.auditLog.findMany({
    where,
    include: { store: { select: { id: true, name: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: take + 1,
    ...(cursor && { cursor: { id: cursor }, skip: 1 }),
  });
  const page = rows.slice(0, take);
  const actors = await db.user.findMany({ where: { id: { in: page.flatMap((r) => r.actorId ?? []) } }, select: { id: true, name: true } });
  const names = new Map(actors.map((a) => [a.id, a.name]));
  return {
    entries: page.map((r) => ({ id: r.id, createdAt: r.createdAt, store: r.store, who: (r.actorId && names.get(r.actorId)) || "System", what: describe(r.action, r.data) })),
    next: rows.length > take ? page.at(-1)!.id : undefined,
  };
}
