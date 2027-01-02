"use client";

import { useEffect } from "react";

/** Moves this browser's wishlist to the account, once per page load. Nothing on the page changes, so there is nothing to show. */
export function KeepWishlist() {
  useEffect(() => void fetch("/wishlist/keep", { method: "POST" }).catch(() => {}), []);
  return null;
}
