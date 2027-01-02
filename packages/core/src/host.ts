export type HostTarget =
  | { kind: "subdomain"; slug: string }
  | { kind: "custom"; hostname: string };

/** Lower-cases and strips the port and trailing dot. Returns null for anything odd. */
export function normaliseHost(host: string): string | null {
  const name = host.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
  return /^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(name) && name.length <= 253 ? name : null;
}

/** Decides which shop a request is for. The root domain itself is not a shop. */
export function parseHost(host: string, rootDomain: string): HostTarget | null {
  const name = normaliseHost(host);
  const root = normaliseHost(rootDomain);
  if (!name || !root || name === root) return null;
  if (name.endsWith(`.${root}`)) {
    const slug = name.slice(0, -(root.length + 1));
    return slug.includes(".") || slug === "www" ? null : { kind: "subdomain", slug };
  }
  return { kind: "custom", hostname: name };
}

/** The public address of a shop: its own domain when it has one that works, otherwise the free one. */
export function shopUrl(slug: string, domain = ""): string {
  if (domain) return `https://${domain}`;
  const root = process.env.ROOT_DOMAIN ?? "localhost";
  return root === "localhost" ? `http://${slug}.localhost:${process.env.STOREFRONT_PORT ?? 3000}` : `https://${slug}.${root}`;
}
