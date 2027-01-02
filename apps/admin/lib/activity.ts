import { RAISABLE, type Raisable } from "@fashionos/core";
import { getDb, type Prisma } from "@fashionos/db";
import { statusLabels } from "@/components/shop-table";
import { date } from "./format";

/** An audit entry in words. */
export function describe(action: string, data: unknown): string {
  const d = (data ?? {}) as Record<string, string | number | boolean>;
  const status = (value: unknown) => statusLabels[value as keyof typeof statusLabels] ?? String(value);
  if (action === "store.created") return `Shop opened on the ${d.plan} plan`;
  if (action === "store.status") return `Status: ${status(d.from)} to ${status(d.to)}${d.reason ? `. ${d.reason}` : ""}`;
  if (action === "store.plan") return `Plan: ${d.from} to ${d.to}`;
  if (action === "store.limits") {
    const set = Object.entries(d).filter(([, value]) => value !== "plan").map(([name, value]) => `${RAISABLE[name as Raisable] ?? name} ${value}`);
    return set.length ? `Extra room: ${set.join(", ")}` : "Limits back to what the plan allows";
  }
  if (action === "store.fee") return `${d.months} ${d.months === 1 ? "month" : "months"} added, ${d.amount}, paid until ${date(new Date(String(d.until)))}. ${d.note}`;
  if (action === "store.paid_until") return `Paid until ${date(new Date(String(d.until)))}${d.from ? `, was ${date(new Date(String(d.from)))}` : ""}. ${d.reason}`;
  if (action === "store.fee_back") return `${d.amount} sent back. ${d.reason}`;
  if (action === "store.owner") return `Owner: ${d.from} to ${d.to}`;
  if (action === "store.product_held") return `Product taken off sale: ${d.product}. ${d.reason}`;
  if (action === "store.product_freed") return `Product may be sold again: ${d.product}`;
  if (action === "store.identity") return [d.name && `Name: ${d.oldName} to ${d.name}`, d.slug && `Web address: ${d.oldSlug} to ${d.slug}`].filter(Boolean).join(". ");
  if (action === "store.note") return `Note: ${d.note}`;
  if (action === "plan.created") return `New plan ${d.plan}: ${d.price} a month${d.offered === false ? ", not offered" : ""}`;
  if (action === "plan.saved") return `Plan ${d.plan} changed: ${d.oldPrice ? `${d.oldPrice} to ` : ""}${d.price} a month${d.offered === false ? ", not offered" : ""}`;
  if (action === "help.answered") return "Answered a question";
  if (action === "settings.support") return "Support contact changed";
  if (action === "settings.notice") return d.notice ? `Notice to sellers: ${d.notice}` : "Notice to sellers taken down";
  if (action === "user.signed_out") return `Signed out everywhere: ${d.email}`;
  if (action === "user.two_step_off") return `Two-step login turned off for ${d.email}`;
  if (action === "domain.connected") return `Own domain connected: ${d.domain}`;
  if (action === "domain.bought") return `Domain bought: ${d.domain}, the seller paid ${d.paid}`;
  if (action === "domain.renewed") return `Domain renewed: ${d.domain}, the seller paid ${d.paid}`;
  if (action === "domain.refused") return `Domain not bought: ${d.domain}, ${d.amount} sent back. ${d.reason}`;
  if (action === "settings.domains") return `Selling domains changed: fee ₹${Number(d.domainFeePaise) / 100}, endings ${d.domainEndings || "none"}`;
  if (action === "domain.removed") return `Own domain removed: ${d.domain}`;
  if (action === "user.corrected") return `Account corrected: ${d.email}${d.to ? ` is now ${d.to}` : ""}${d.name ? `, name ${d.name}` : ""}`;
  if (action === "user.password_link") return `New password link for ${d.email}`;
  if (action === "store.appearance_changed") return "Shop appearance changed";
  if (action === "platform_admin.granted") return d.email ? `Made ${d.email} a platform admin` : "Made a platform admin";
  if (action === "platform_admin.removed") return `Took admin access from ${d.email}`;
  return action;
}

/** Kinds of entries, to look through one at a time. Each is how the action's name starts. */
export const kinds = { shops: ["Shops", "store."], domains: ["Domains", "domain."], people: ["Users", "user.", "platform_admin."], platform: ["Plans and settings", "plan.", "settings."], help: ["Help", "help."] } as const;
export const ofKind = (kind: keyof typeof kinds) => ({ OR: kinds[kind].slice(1).map((start) => ({ action: { startsWith: start } })) });

/** Entries with the name of whoever did each one. */
export async function listActivity(where: Prisma.AuditLogWhereInput, take: number, cursor?: string) {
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
