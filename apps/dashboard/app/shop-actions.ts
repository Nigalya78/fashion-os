"use server";

import {
  acceptInvite, askForHelp, mailHelpRequest, orderDomain, renewDomain, cancelInvite, CatalogueError, connectDomain, OrderError, removeDomain, createCoupon, createInvite, createShopperReset, deleteCoupon, findMembership, ProfileError, rateLimiter,
  deleteBanner, removeMember, requireShop, saveBanner, saveHomeSettings, setBannerImage, setCouponActive, setMessageDone, setReviewStatus, updateBanner, setProfileImage, ShopperError, TeamError, updateProfile,
} from "@fashionos/core";
import { MAX_UPLOAD_BYTES } from "@fashionos/core/media";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireUser } from "@/lib/auth";
import { at } from "@/lib/base-path";
import { shopUrl } from "@/lib/shop";
import type { FormState } from "./catalogue-actions";

async function run(path: string, work: (userId: string) => Promise<unknown>): Promise<FormState> {
  const user = await requireUser();
  try {
    await work(user.id);
  } catch (error) {
    if (error instanceof ProfileError || error instanceof CatalogueError) return { error: error.message, field: error.field };
    if (error instanceof OrderError) return { error: error.message, field: error.field };
    if (error instanceof TeamError || error instanceof ShopperError) return { error: error.message };
    throw error;
  }
  revalidatePath(path, "layout");
  return { saved: true };
}

export async function updateProfileAction(storeSlug: string, _: FormState, form: FormData) {
  return run(`/${storeSlug}`, (userId) => updateProfile(userId, storeSlug, Object.fromEntries(form)));
}

const uploads = rateLimiter(30, 10 * 60_000);

export async function uploadShopImageAction(storeSlug: string, which: "logo" | "banner", form: FormData) {
  return run(`/${storeSlug}`, async (userId) => {
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) throw new ProfileError("Choose a photo");
    if (file.size > MAX_UPLOAD_BYTES) throw new ProfileError("Use a photo under 4 MB");
    if (!uploads(userId)) throw new ProfileError("That is a lot of photos at once. Wait a few minutes.");
    await setProfileImage(userId, storeSlug, which === "logo" ? "logo" : "banner", new Uint8Array(await file.arrayBuffer()));
  });
}

export async function removeShopImageAction(storeSlug: string, which: "logo" | "banner") {
  return run(`/${storeSlug}`, (userId) => setProfileImage(userId, storeSlug, which === "logo" ? "logo" : "banner", null));
}

export async function saveHomeAction(storeSlug: string, _: FormState, form: FormData) {
  return run(`/${storeSlug}`, (userId) => saveHomeSettings(userId, storeSlug, Object.fromEntries(form)));
}

/** Saves the words first; the id comes back so a picture can follow. */
export async function saveBannerAction(storeSlug: string, bannerId: string, form: FormData) {
  let id = "";
  const result = await run(`/${storeSlug}`, async (userId) => {
    id = await saveBanner(userId, storeSlug, bannerId, Object.fromEntries(form));
  });
  return { ...result, id };
}

export async function updateBannerAction(storeSlug: string, bannerId: string, what: "show" | "hide" | "first") {
  return run(`/${storeSlug}`, (userId) => updateBanner(userId, storeSlug, bannerId, what === "show" || what === "hide" ? what : "first"));
}

export async function deleteBannerAction(storeSlug: string, bannerId: string) {
  return run(`/${storeSlug}`, (userId) => deleteBanner(userId, storeSlug, bannerId));
}

export async function uploadBannerImageAction(storeSlug: string, bannerId: string, form: FormData) {
  return run(`/${storeSlug}`, async (userId) => {
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) throw new ProfileError("Choose a photo");
    if (file.size > MAX_UPLOAD_BYTES) throw new ProfileError("Use a photo under 4 MB");
    if (!uploads(userId)) throw new ProfileError("That is a lot of photos at once. Wait a few minutes.");
    await setBannerImage(userId, storeSlug, bannerId, new Uint8Array(await file.arrayBuffer()));
  });
}

export async function removeBannerImageAction(storeSlug: string, bannerId: string) {
  return run(`/${storeSlug}`, (userId) => setBannerImage(userId, storeSlug, bannerId, null));
}

/** Discounts cost the shop money, so staff logins cannot change them. */
async function couponShop(userId: string, storeSlug: string) {
  if ((await findMembership(userId, storeSlug))?.role === "STAFF") throw new CatalogueError("Only the owner or a manager can change discounts");
  return requireShop(userId, storeSlug);
}

export async function createCouponAction(storeSlug: string, _: FormState, form: FormData) {
  return run(`/${storeSlug}`, async (userId) => createCoupon(await couponShop(userId, storeSlug), Object.fromEntries(form)));
}

export async function toggleCouponAction(storeSlug: string, couponId: string, isActive: boolean) {
  return run(`/${storeSlug}`, async (userId) => setCouponActive(await couponShop(userId, storeSlug), couponId, isActive));
}

export async function deleteCouponAction(storeSlug: string, couponId: string) {
  return run(`/${storeSlug}`, async (userId) => deleteCoupon(await couponShop(userId, storeSlug), couponId));
}

/** The link is returned once; only its hash is kept. */
export async function createInviteAction(storeSlug: string, role: string): Promise<{ error?: string; path?: string }> {
  let token = "";
  const result = await run(`/${storeSlug}/team`, async (userId) => {
    token = await createInvite(userId, storeSlug, role);
  });
  return result.error ? { error: result.error } : { path: `/join/${token}` };
}

export async function createShopperLinkAction(storeSlug: string, phone: string): Promise<{ error?: string; link?: string }> {
  let token = "";
  let domain = "";
  const result = await run(`/${storeSlug}/customers`, async (userId) => {
    domain = (await findMembership(userId, storeSlug))?.store.domain ?? "";
    token = await createShopperReset(userId, storeSlug, phone);
  });
  return result.error ? { error: result.error } : { link: `${shopUrl(storeSlug, domain)}/account/reset?link=${token}` };
}

export async function cancelInviteAction(storeSlug: string, inviteId: string) {
  return run(`/${storeSlug}/team`, (userId) => cancelInvite(userId, storeSlug, inviteId));
}

export async function removeMemberAction(storeSlug: string, membershipId: string) {
  return run(`/${storeSlug}/team`, (userId) => removeMember(userId, storeSlug, membershipId));
}

export async function acceptInviteAction(token: string) {
  const user = await requireUser();
  let slug = "";
  try {
    slug = await acceptInvite(user.id, token);
  } catch (error) {
    if (error instanceof TeamError) return { error: error.message };
    throw error;
  }
  redirect(`/${slug}`);
}

export async function setReviewAction(storeSlug: string, reviewId: string, status: "PUBLISHED" | "HIDDEN") {
  return run(`/${storeSlug}`, (userId) => setReviewStatus(userId, storeSlug, reviewId, status));
}

export async function setMessageAction(storeSlug: string, messageId: string, isDone: boolean) {
  return run(`/${storeSlug}`, (userId) => setMessageDone(userId, storeSlug, messageId, isDone));
}

const names = rateLimiter(10, 10 * 60_000);

export async function connectDomainAction(storeSlug: string, _: FormState, form: FormData) {
  return run(`/${storeSlug}`, async (userId) => {
    if (!names(userId)) throw new OrderError("Too many tries. Wait a few minutes.");
    await connectDomain(userId, storeSlug, String(form.get("domain") ?? ""));
  });
}

/** Goes on to the payment when everything is filled in. */
export async function orderDomainAction(storeSlug: string, hostname: string, _: FormState, form: FormData) {
  let order = "";
  const result = await run(`/${storeSlug}`, async (userId) => {
    if (!names(userId)) throw new OrderError("Too many tries. Wait a few minutes.");
    order = await orderDomain(userId, storeSlug, hostname, Object.fromEntries(form));
  });
  return order ? { ...result, next: at(`/${storeSlug}/domain/pay?order=${order}`) } : result;
}

export async function renewDomainAction(storeSlug: string, _: FormState) {
  let order = "";
  const result = await run(`/${storeSlug}`, async (userId) => {
    if (!names(userId)) throw new OrderError("Too many tries. Wait a few minutes.");
    order = await renewDomain(userId, storeSlug);
  });
  return order ? { ...result, next: at(`/${storeSlug}/domain/pay?order=${order}`) } : result;
}

export async function removeDomainAction(storeSlug: string) {
  return run(`/${storeSlug}`, (userId) => removeDomain(userId, storeSlug));
}

export async function askForHelpAction(storeSlug: string, _: FormState, form: FormData) {
  return run(`/${storeSlug}`, async (userId) => {
    const asked = await askForHelp(userId, storeSlug, form.get("question"));
    after(() => mailHelpRequest(asked));
  });
}
