import { findStoreByHost } from "@fashionos/core";
import { notFound } from "next/navigation";
import { cache } from "react";

/** The shop for this host, looked up once per request. Unknown hosts are a 404. */
export const getStore = cache(async (host: string) => {
  const store = await findStoreByHost(decodeURIComponent(host), process.env.ROOT_DOMAIN ?? "localhost");
  if (!store) notFound();
  return store;
});
