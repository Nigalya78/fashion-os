import { normaliseHost } from "@fashionos/core/host";
import { NextResponse, type NextRequest } from "next/server";

// Every visit is rewritten under /s/<host>, so one app serves every shop domain.
// The root address itself is FashionOS's own website.
// A direct request for /s/<other-host> is rewritten too and therefore 404s.
export function proxy(request: NextRequest) {
  // A broken %-escape would make page code throw, so it is turned away here.
  try {
    decodeURIComponent(request.nextUrl.pathname);
  } catch {
    return new NextResponse("Bad request", { status: 400 });
  }
  const host = normaliseHost(request.headers.get("host") ?? "") ?? "unknown";
  const root = normaliseHost(process.env.ROOT_DOMAIN ?? "localhost");
  const url = request.nextUrl.clone();
  url.pathname = `${host === root || host === `www.${root}` ? "/fashionos" : `/s/${host}`}${url.pathname === "/" ? "" : url.pathname}`;
  // For the layout, which sends people on to the shop's own domain. Always set here, so a visitor cannot choose it.
  const headers = new Headers(request.headers);
  headers.set("x-shop-path", `${request.nextUrl.pathname}${request.nextUrl.search}`);
  return NextResponse.rewrite(url, { request: { headers } });
}

export const config = { matcher: ["/((?!_next/|media/|favicon.ico|icon.svg).*)"] };
