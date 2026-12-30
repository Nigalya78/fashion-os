import { getDb } from "@fashionos/db";
import { themeChoiceSchema, themeFromChoice } from "@fashionos/themes";
import { findMembership } from "./stores";

export class NotAllowedError extends Error {
  constructor() {
    super("You cannot change this shop");
  }
}

/** Owners and managers only. Store is a platform table, so the check is here. */
export async function setAppearance(userId: string, storeSlug: string, choice: unknown) {
  const theme = themeFromChoice(themeChoiceSchema.parse(choice));
  const membership = await findMembership(userId, storeSlug);
  if (!membership || membership.role === "STAFF" || membership.store.status !== "ACTIVE") {
    throw new NotAllowedError();
  }
  const db = getDb();
  await db.$transaction([
    db.store.update({ where: { id: membership.storeId }, data: { theme, themeDraft: theme } }),
    db.auditLog.create({
      data: { actorId: userId, storeId: membership.storeId, action: "store.appearance_changed", data: theme },
    }),
  ]);
}
