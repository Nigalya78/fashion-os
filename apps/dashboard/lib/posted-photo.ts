import { CatalogueError, rateLimiter, type Shop } from "@fashionos/core";
import { MAX_UPLOAD_BYTES } from "@fashionos/core/media";

const uploads = rateLimiter(60, 10 * 60_000);

/** The posted photo, within the size and rate limits. */
export async function postedPhoto(shop: Shop, form: FormData): Promise<Uint8Array> {
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) throw new CatalogueError("Choose a photo", "file");
  if (file.size > MAX_UPLOAD_BYTES) throw new CatalogueError("Use a photo under 4 MB", "file");
  if (!uploads(shop.id)) throw new CatalogueError("That is a lot of photos at once. Wait a few minutes.");
  return new Uint8Array(await file.arrayBuffer());
}
