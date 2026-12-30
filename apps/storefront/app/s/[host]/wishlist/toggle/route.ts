import { isId } from "@fashionos/core";
import { isSameOrigin, readForm, seeOther } from "@/lib/request";
import { readWishlist, writeWishlist } from "@/lib/shopper";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const id = String((await readForm(request))?.get("productId") ?? "");
  if (!isId(id)) return new Response("Bad request", { status: 400 });
  const saved = await readWishlist();
  await writeWishlist(saved.includes(id) ? saved.filter((x) => x !== id) : [id, ...saved]);
  return request.headers.get("accept")?.includes("json") ? Response.json({ ok: true }) : seeOther("/wishlist");
}
