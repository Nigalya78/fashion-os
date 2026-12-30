import { normaliseHost } from "@fashionos/core/host";
import { NextResponse, type NextRequest } from "next/server";

// Every visit is rewritten under /s/<host>, so one app serves every shop domain.
// A direct request for /s/<other-host> is rewritten too and therefore 404s.
export function proxy(request: NextRequest) {
  // A broken %-escape would make page code throw, so it is turned away here.
  try {
    decodeURIComponent(request.nextUrl.pathname);
  } catch {
    return new NextResponse("Bad request", { status: 400 });
  }
  const host = normaliseHost(request.headers.get("host") ?? "") ?? "unknown";
  const url = request.nextUrl.clone();
  url.pathname = `/s/${host}${url.pathname === "/" ? "" : url.pathname}`;
  return NextResponse.rewrite(url);
}

export const config = { matcher: ["/((?!_next/|media/|favicon.ico|icon.svg|robots.txt).*)"] };
