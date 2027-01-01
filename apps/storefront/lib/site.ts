import { headers } from "next/headers";

/** The shop's own address, as the visitor reached it. */
export async function siteUrl() {
  const list = await headers();
  return new URL(`${list.get("x-forwarded-proto")?.split(",")[0] === "https" ? "https" : "http"}://${list.get("host")}`);
}
