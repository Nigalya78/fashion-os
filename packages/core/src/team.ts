import { getDb } from "@fashionos/db";
import { createHash, randomBytes } from "node:crypto";
import { isId } from "./ids";
import { getLimits } from "./plans";
import { findMembership } from "./stores";

export class TeamError extends Error {}

const INVITE_DAYS = 7;
/** Held while staff places are counted or taken, so the plan limit holds. */
const lockTeam = (tx: { $queryRaw: ReturnType<typeof getDb>["$queryRaw"] }, storeId: string) =>
  tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${"team:" + storeId}))::text`;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Only the owner decides who works on the shop. */
async function requireOwner(userId: string, storeSlug: string) {
  const membership = await findMembership(userId, storeSlug);
  if (!membership || membership.role !== "OWNER") throw new TeamError("Only the shop owner can manage staff");
  return membership.store;
}

export async function listTeam(userId: string, storeSlug: string) {
  const store = await requireOwner(userId, storeSlug);
  const db = getDb();
  const [members, invites] = await Promise.all([
    db.membership.findMany({ where: { storeId: store.id }, include: { user: { select: { name: true, email: true } } }, orderBy: { createdAt: "asc" } }),
    db.invite.findMany({ where: { storeId: store.id, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } }),
  ]);
  return { members, invites, limit: getLimits(store).staffLogins };
}

/** Returns the secret for the link. It is not stored, so it can only be shown now. */
export async function createInvite(userId: string, storeSlug: string, role: unknown) {
  const store = await requireOwner(userId, storeSlug);
  if (role !== "STAFF" && role !== "MANAGER") throw new TeamError("Choose what they can do");
  const limit = getLimits(store).staffLogins;
  const token = randomBytes(24).toString("base64url");
  await getDb().$transaction(async (tx) => {
    await lockTeam(tx, store.id);
    await tx.invite.deleteMany({ where: { storeId: store.id, expiresAt: { lte: new Date() } } });
    const used = (await tx.membership.count({ where: { storeId: store.id, role: { not: "OWNER" } } }))
      + (await tx.invite.count({ where: { storeId: store.id } }));
    if (limit !== -1 && used >= limit) {
      throw new TeamError(`Your plan allows ${limit} staff ${limit === 1 ? "login" : "logins"}. Remove one, or move to a bigger pack under Your plan.`);
    }
    await tx.invite.create({
      data: { storeId: store.id, role, tokenHash: hash(token), expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000) },
    });
  });
  return token;
}

export async function cancelInvite(userId: string, storeSlug: string, inviteId: string) {
  const store = await requireOwner(userId, storeSlug);
  if (isId(inviteId)) await getDb().invite.deleteMany({ where: { id: inviteId, storeId: store.id } });
}

export async function removeMember(userId: string, storeSlug: string, membershipId: string) {
  const store = await requireOwner(userId, storeSlug);
  if (!isId(membershipId)) return;
  // The owner cannot be removed.
  await getDb().membership.deleteMany({ where: { id: membershipId, storeId: store.id, role: { not: "OWNER" } } });
}

export function findInvite(token: string) {
  return getDb().invite.findFirst({
    where: { tokenHash: hash(token), expiresAt: { gt: new Date() } },
    include: { store: { select: { name: true, slug: true } } },
  });
}

/** The link works once. */
export async function acceptInvite(userId: string, token: string) {
  const invite = await findInvite(token);
  if (!invite) throw new TeamError("This invite link has expired or was already used");
  await getDb().$transaction(async (tx) => {
    await lockTeam(tx, invite.storeId);
    const { count } = await tx.invite.deleteMany({ where: { id: invite.id } });
    if (!count) throw new TeamError("This invite link has expired or was already used");
    await tx.membership.upsert({
      where: { userId_storeId: { userId, storeId: invite.storeId } },
      create: { userId, storeId: invite.storeId, role: invite.role },
      update: {},
    });
  });
  return invite.store.slug;
}
