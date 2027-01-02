import { addProductImage, CatalogueError, requireShop } from "@fashionos/core";
import { MAX_UPLOAD_BYTES } from "@fashionos/core/media";
import { getAuth } from "@/lib/auth";
import { postedPhoto } from "@/lib/posted-photo";

const refuse = (error: string, status: number) => Response.json({ error }, { status });

/** Only this dashboard's own pages may send photos, not another site using the seller's sign-in. */
function fromHere(request: Request) {
  try {
    return new URL(request.headers.get("origin") ?? "").host === (request.headers.get("x-forwarded-host") ?? request.headers.get("host"));
  } catch {
    return false;
  }
}

/**
 * Adds one photo to a product. Not a server action, because those run one after another and redraw the page each time;
 * here the browser sends a few side by side and redraws once at the end.
 */
export async function POST(request: Request) {
  if (!fromHere(request)) return refuse("Not allowed", 403);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES + 100_000) return refuse("Use a photo under 4 MB", 413);
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) return refuse("You are signed out. Sign in and try again.", 401);
  const form = await request.formData().catch(() => null);
  if (!form) return refuse("Choose a photo", 400);
  try {
    const shop = await requireShop(session.user.id, String(form.get("shop")));
    const place = form.get("place");
    await addProductImage(shop, String(form.get("product")), await postedPhoto(shop, form), form.getAll("variants").map(String), place === null ? undefined : Number(place));
    return Response.json({ saved: true });
  } catch (error) {
    if (error instanceof CatalogueError) return refuse(error.message, 400);
    throw error;
  }
}
