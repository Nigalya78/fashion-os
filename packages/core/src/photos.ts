import { withStore } from "@fashionos/db";
import { deleteImage, ImageError, saveImage } from "./media";
import { getLimits, showMb, type PlanSource } from "./plans";

// A shop's photos and the room they take. Every photo is saved and removed through here.

const MB = 1024 * 1024;

/** MB used by the shop's photos. */
export async function photoMbUsed(storeId: string): Promise<number> {
  const total = await withStore(storeId, (tx) => tx.storedPhoto.aggregate({ _sum: { bytes: true } }));
  return (total._sum.bytes ?? 0) / MB;
}

/** Saves a photo if the plan has room left, and returns its key. The last one may go a little over. */
export async function savePhoto(shop: PlanSource & { id: string }, input: Uint8Array): Promise<string> {
  const { photoMb } = getLimits(shop);
  if (photoMb !== -1 && (await photoMbUsed(shop.id)) >= photoMb) {
    throw new ImageError(`Your ${showMb(photoMb)} for photos is full. Remove photos you no longer need, or move to a bigger pack under Your plan.`);
  }
  const { key, bytes } = await saveImage(shop.id, input);
  try {
    await withStore(shop.id, (tx) => tx.storedPhoto.create({ data: { key, storeId: shop.id, bytes } }));
  } catch (error) {
    await deleteImage(key);
    throw error;
  }
  return key;
}

/** Removes photos' files. One stops counting only once it is really gone. */
export async function deletePhoto(storeId: string, ...keys: string[]): Promise<void> {
  const gone = (await Promise.all(keys.map(async (key) => ((await deleteImage(key)) ? key : "")))).filter(Boolean);
  if (!gone.length) return;
  try {
    await withStore(storeId, (tx) => tx.storedPhoto.deleteMany({ where: { key: { in: gone } } }));
  } catch (error) {
    // What the seller did has worked; only the count is behind.
    console.error("Could not take a photo off the count", error);
  }
}
