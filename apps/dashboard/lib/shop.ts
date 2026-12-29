import { findMembership } from "@fashionos/core";
import { notFound } from "next/navigation";
import { cache } from "react";
import { requireUser } from "./auth";

/** Looked up once per request. */
export const getMembership = cache(findMembership);

/** For shop pages: signed in and a member, or nothing. */
export async function requireShopPage(params: Promise<{ storeSlug: string }>) {
  const user = await requireUser();
  const membership = await getMembership(user.id, (await params).storeSlug);
  if (!membership) notFound();
  return membership.store;
}

/** The public address of a shop. */
export function shopUrl(slug: string) {
  const root = process.env.ROOT_DOMAIN ?? "localhost";
  return root === "localhost"
    ? `http://${slug}.localhost:${process.env.STOREFRONT_PORT ?? 3000}`
    : `https://${slug}.${root}`;
}
