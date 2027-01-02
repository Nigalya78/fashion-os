import { headers } from "next/headers";

/** The shop's main address: its own domain when it has one, so search engines see one shop and not two. Otherwise as the visitor reached it. */
export async function siteUrl(domain = "") {
  if (domain) return new URL(`https://${domain}`);
  const list = await headers();
  return new URL(`${list.get("x-forwarded-proto")?.split(",")[0] === "https" ? "https" : "http"}://${list.get("host")}`);
}
