import { findStoreByHost } from "@fashionos/core";

// The shop site uses plain route handlers, not server actions: a server action's
// redirect is fetched internally under the wrong host, which loses the shop.

/** Rejects posts from any other site, including another shop's subdomain. */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return !!origin && URL.canParse(origin) && new URL(origin).host === request.headers.get("host");
}

/** The shop comes from the address the shopper is on, never from the form. */
export function storeForRequest(request: Request) {
  return findStoreByHost(request.headers.get("host") ?? "", process.env.ROOT_DOMAIN ?? "localhost");
}

/** The posted form, or null when the body is not a form. */
export function readForm(request: Request): Promise<FormData | null> {
  return request.formData().catch(() => null);
}

/** Vercel sets this header itself, so a visitor cannot forge it there. */
export function clientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

/** Relative, so the browser stays on the shop's own address. */
export function seeOther(path: string) {
  return new Response(null, { status: 303, headers: { Location: path } });
}
