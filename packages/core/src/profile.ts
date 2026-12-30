import { getDb } from "@fashionos/db";
import { z } from "zod";
import { deleteImage, ImageError, saveImage } from "./media";
import { parseProfile, profileSchema } from "./profile-rules";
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
  const { logoKey, bannerKey } = parseProfile(store.profile);
  await getDb().store.update({ where: { id: store.id }, data: { name: name.data, profile: { ...details.data, logoKey, bannerKey } } });
}

/** Sets the logo or the home page banner, or removes it when `bytes` is null. */
export async function setProfileImage(userId: string, storeSlug: string, which: "logo" | "banner", bytes: Uint8Array | null) {
  const store = await requireManager(userId, storeSlug);
  const field = which === "logo" ? "logoKey" : "bannerKey";
  let key = "";
  if (bytes) {
    try {
      key = await saveImage(store.id, bytes);
    } catch (error) {
      if (error instanceof ImageError) throw new ProfileError(error.message, "file");
      throw error;
    }
  }
  const profile = parseProfile(store.profile);
  await getDb().store.update({ where: { id: store.id }, data: { profile: { ...profile, [field]: key } } });
  if (profile[field]) await deleteImage(profile[field]);
}
