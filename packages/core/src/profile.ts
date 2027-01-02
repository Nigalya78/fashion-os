import { getDb } from "@fashionos/db";
import { z } from "zod";
import { ImageError } from "./media";
import { deletePhoto, savePhoto } from "./photos";
import { parseProfile, profileSchema, type Profile } from "./profile-rules";
import { findMembership } from "./stores";
import { fieldErrors } from "./validation";

export class ProfileError extends Error {
  constructor(message: string, readonly field?: string) {
    super(message);
  }
}

const shopName = z.string().trim().min(2, "Enter the shop name").max(80, "Use at most 80 characters")
  .regex(/[\p{L}\p{N}]/u, "Enter the shop name");

/** Owners and managers only. Store is a platform table, so the check is here. */
export async function requireManager(userId: string, storeSlug: string) {
  const membership = await findMembership(userId, storeSlug);
  if (!membership || membership.role === "STAFF" || membership.store.status !== "ACTIVE") {
    throw new ProfileError("You cannot change this shop");
  }
  return membership.store;
}

export async function updateProfile(userId: string, storeSlug: string, input: Record<string, unknown>) {
  const name = shopName.safeParse(input.name);
  if (!name.success) throw new ProfileError(name.error.issues[0]!.message, "name");
  const details = profileSchema.safeParse(input);
  if (!details.success) {
    const [field, message] = Object.entries(fieldErrors(details.error))[0]!;
    throw new ProfileError(message, field);
  }
  const store = await requireManager(userId, storeSlug);
  await changeProfile(store.id, ({ logoKey, bannerKey }) => ({ name: name.data, profile: { ...details.data, logoKey, bannerKey } }));
}

/** Changes the saved details with the row locked, so two saves cannot undo each other. */
async function changeProfile(storeId: string, edit: (profile: Profile) => { name?: string; profile: Profile }) {
  await getDb().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT 1 FROM "Store" WHERE "id" = ${storeId} FOR UPDATE`;
    const row = await tx.store.findUniqueOrThrow({ where: { id: storeId }, select: { profile: true } });
    const next = edit(parseProfile(row.profile));
    await tx.store.update({ where: { id: storeId }, data: { ...next, profile: { ...next.profile } } });
  });
}

/** Sets the logo or the home page banner, or removes it when `bytes` is null. */
export async function setProfileImage(userId: string, storeSlug: string, which: "logo" | "banner", bytes: Uint8Array | null) {
  const store = await requireManager(userId, storeSlug);
  const field = which === "logo" ? "logoKey" : "bannerKey";
  let key = "";
  if (bytes) {
    try {
      key = await savePhoto(store, bytes);
    } catch (error) {
      if (error instanceof ImageError) throw new ProfileError(error.message, "file");
      throw error;
    }
  }
  let old = "";
  try {
    await changeProfile(store.id, (profile) => {
      old = profile[field];
      return { profile: { ...profile, [field]: key } };
    });
  } catch (error) {
    if (key) await deletePhoto(store.id, key);
    throw error;
  }
  if (old) await deletePhoto(store.id, old);
}
