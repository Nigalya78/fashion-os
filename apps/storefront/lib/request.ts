import { findStoreByHost, OrderError, ShopperError } from "@fashionos/core";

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

type Answer = { next?: string; message?: string };

/** For the forms sent by PostForm: every check first, then the work, then an answer it understands. */
export async function answerForm(request: Request, allow: (key: string) => boolean,
  work: (store: NonNullable<Awaited<ReturnType<typeof storeForRequest>>>, form: FormData) => Promise<Answer>) {
  const fail = (error: string, status: number, fields?: Record<string, string>) => Response.json({ error, fields }, { status });
  if (!isSameOrigin(request)) return fail("Forbidden", 403);
  const [form, store] = await Promise.all([readForm(request), storeForRequest(request)]);
  if (!form) return fail("Bad request", 400);
  if (!store || store.status === "PAUSED") return fail("Shop not found", 404);
  if (!allow(`${store.id}:${clientIp(request)}`)) return fail("Too many tries. Please wait a few minutes.", 429);
  try {
    return Response.json({ ok: true, ...(await work(store, form)) });
  } catch (error) {
    if (error instanceof ShopperError) return fail(error.message, 422, error.fields);
    if (error instanceof OrderError) return fail(error.message, 422, error.fields ?? (error.field ? { [error.field]: error.message } : undefined));
    throw error;
  }
}
