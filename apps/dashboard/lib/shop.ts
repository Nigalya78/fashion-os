import { findMembership } from "@fashionos/core";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { requireUser } from "./auth";

export { shopUrl } from "@fashionos/core/host";

/** Looked up once per request. Only for the frame and the plan pages: everywhere else a shop must be opened first. */
export const getAnyMembership = cache(findMembership);

/** A new shop leads to its plan page until the first payment. */
export async function getMembership(userId: string, storeSlug: string) {
  const membership = await getAnyMembership(userId, storeSlug);
  if (membership?.store.opensOnPayment) redirect(`/${membership.store.slug}/plan`);
  return membership;
}

/** For shop pages: signed in and a member, or nothing. */
export async function requireShopPage(params: Promise<{ storeSlug: string }>) {
  const user = await requireUser();
  const membership = await getMembership(user.id, (await params).storeSlug);
  if (!membership) notFound();
  return membership.store;
}
