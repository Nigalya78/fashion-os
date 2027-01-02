import { findMembership } from "@fashionos/core";
import { notFound } from "next/navigation";
import { cache } from "react";
import { requireUser } from "./auth";

export { shopUrl } from "@fashionos/core/host";

/** Looked up once per request. */
export const getMembership = cache(findMembership);

/** For shop pages: signed in and a member, or nothing. */
export async function requireShopPage(params: Promise<{ storeSlug: string }>) {
  const user = await requireUser();
  const membership = await getMembership(user.id, (await params).storeSlug);
  if (!membership) notFound();
  return membership.store;
}
