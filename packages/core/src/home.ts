import { randomUUID } from "node:crypto";
import { getDb } from "@fashionos/db";
import { bannerSchema, homeSections, homeWords, MAX_BANNERS, menuLinks, parseHome, type Home, type HomeWord, type MenuLink } from "./home-rules";
import { ImageError } from "./media";
import { deletePhoto, savePhoto } from "./photos";
import { ProfileError, requireManager } from "./profile";
import { fieldErrors } from "./validation";

/** Changes the saved home page with the row locked, so two tabs cannot undo each other. */
async function change<T>(userId: string, storeSlug: string, edit: (home: Home) => T): Promise<T> {
  const { id } = await requireManager(userId, storeSlug);
  return getDb().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT 1 FROM "Store" WHERE "id" = ${id} FOR UPDATE`;
    const home = parseHome((await tx.store.findUniqueOrThrow({ where: { id }, select: { home: true } })).home);
    const result = edit(home);
    await tx.store.update({ where: { id }, data: { home: { ...home } } });
    return result;
  });
}

const found = (home: Home, bannerId: string) => {
  const banner = home.banners.find((b) => b.id === bannerId);
  if (!banner) throw new ProfileError("That banner is no longer there");
  return banner;
};

/** Form fields: the announcement, any replaced words, and one ticked box for each section to show. */
export async function saveHomeSettings(userId: string, storeSlug: string, input: Record<string, unknown>) {
  const announcement = String(input.announcement ?? "").trim();
  if (announcement.length > 100) throw new ProfileError("Use at most 100 characters", "announcement");
  // A box that is not on the form keeps what was saved. An empty one clears it.
  const words = Object.entries(homeWords).filter(([name]) => input[name] !== undefined).map(([name, max]) => {
    const value = String(input[name] ?? "").trim();
    if (value.length > max) throw new ProfileError(`Use at most ${max} characters`, name);
    return [name as HomeWord, value] as const;
  });
  await change(userId, storeSlug, (home) => {
    home.announcement = announcement;
    for (const [name, value] of words) home.words[name] = value;
    for (const name of Object.keys(homeSections) as (keyof typeof homeSections)[]) home.sections[name] = input[name] === "on";
    home.menu = (Object.keys(menuLinks) as MenuLink[]).filter((name) => input[`menu-${name}`] === "on");
  });
}

/** Adds a banner when `bannerId` is blank, and returns its id. */
export async function saveBanner(userId: string, storeSlug: string, bannerId: string, input: Record<string, unknown>): Promise<string> {
  const parsed = bannerSchema.safeParse(input);
  if (!parsed.success) {
    const [field, message] = Object.entries(fieldErrors(parsed.error))[0]!;
    throw new ProfileError(message, field);
  }
  return change(userId, storeSlug, (home) => {
    if (bannerId) {
      Object.assign(found(home, bannerId), parsed.data);
      return bannerId;
    }
    if (home.banners.length >= MAX_BANNERS) throw new ProfileError(`You can have ${MAX_BANNERS} banners. Remove one to add another.`);
    const id = randomUUID().replaceAll("-", "");
    home.banners.push({ ...parsed.data, id, imageKey: "", active: true });
    return id;
  });
}

export async function updateBanner(userId: string, storeSlug: string, bannerId: string, what: "show" | "hide" | "first") {
  await change(userId, storeSlug, (home) => {
    const banner = found(home, bannerId);
    if (what === "first") home.banners = [banner, ...home.banners.filter((b) => b !== banner)];
    else banner.active = what === "show";
  });
}

export async function deleteBanner(userId: string, storeSlug: string, bannerId: string) {
  const store = await requireManager(userId, storeSlug);
  const key = await change(userId, storeSlug, (home) => {
    const { imageKey } = found(home, bannerId);
    home.banners = home.banners.filter((b) => b.id !== bannerId);
    return imageKey;
  });
  if (key) await deletePhoto(store.id, key);
}

/** Sets a banner's picture, or removes it when `bytes` is null. */
export async function setBannerImage(userId: string, storeSlug: string, bannerId: string, bytes: Uint8Array | null) {
  const store = await requireManager(userId, storeSlug);
  found(parseHome(store.home), bannerId);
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
    old = await change(userId, storeSlug, (home) => {
      const banner = found(home, bannerId);
      const previous = banner.imageKey;
      banner.imageKey = key;
      return previous;
    });
  } catch (error) {
    if (key) await deletePhoto(store.id, key);
    throw error;
  }
  if (old) await deletePhoto(store.id, old);
}
