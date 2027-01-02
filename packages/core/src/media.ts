import { randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { AwsClient } from "aws4fetch";

// Photos go to Cloudflare R2 when its keys are set, and to a local folder otherwise.
// Server only: import from "@fashionos/core/media".

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const KEY = /^[\w-]{1,64}\/[a-f0-9]{32}(-s)?\.webp$/;

export class ImageError extends Error {}

function r2() {
  const { R2_ACCOUNT_ID: account, R2_ACCESS_KEY_ID: accessKeyId, R2_SECRET_ACCESS_KEY: secretAccessKey, R2_BUCKET: bucket } = process.env;
  if (!account || !accessKeyId || !secretAccessKey || !bucket) return null;
  const client = new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto" });
  return async (method: "PUT" | "DELETE", key: string, body?: Uint8Array<ArrayBuffer>, headers?: Record<string, string>) => {
    let response: Response | null;
    // A busy moment there should not fail a seller's upload, or leave a deleted photo behind.
    for (let attempt = 1; ; attempt++) {
      const signed = await client.sign(`https://${account}.r2.cloudflarestorage.com/${bucket}/${key}`, { method, body, headers });
      // Sent as plain bytes, not as the signed request: inside Next.js that goes out as a stream with no length, which R2 refuses.
      response = await fetch(signed.url, { method, headers: signed.headers, body, cache: "no-store" }).catch(() => null);
      if (attempt === 3 || (response && response.status !== 429 && response.status < 500)) break;
      await response?.body?.cancel();
      await new Promise((done) => setTimeout(done, 250 * 2 ** attempt));
    }
    if (!response?.ok) throw new Error(response ? `Photo storage answered ${response.status}` : "Photo storage could not be reached");
  };
}

function localPath(key: string) {
  const root = process.env.MEDIA_DIR ?? resolve(/* turbopackIgnore: true */ process.cwd(), "../../.data/uploads");
  return resolve(/* turbopackIgnore: true */ root, key);
}

async function put(key: string, body: Buffer) {
  const remote = r2();
  if (remote) {
    await remote("PUT", key, new Uint8Array(body), { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable" });
    return;
  }
  // A hosted server's disk does not last, so never pretend to have saved there.
  if (process.env.VERCEL) throw new ImageError("Photo storage is not set up yet");
  await mkdir(dirname(localPath(key)), { recursive: true });
  await writeFile(localPath(key), body);
}

/** JPEG, PNG and WebP by their first bytes; the file name and declared type are not trusted. */
function looksLikePhoto(bytes: Buffer) {
  return bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
    || bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    || (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP");
}

/** Re-encodes to WebP in two sizes, which also strips location and camera data. Shops save theirs with savePhoto, which also counts the size. */
export async function saveImage(storeId: string, input: Uint8Array): Promise<{ key: string; bytes: number }> {
  const bytes = Buffer.from(input);
  if (bytes.length > MAX_UPLOAD_BYTES) throw new ImageError("Use a photo under 4 MB");
  if (!looksLikePhoto(bytes)) throw new ImageError("Use a JPG, PNG or WebP photo");
  const { default: sharp } = await import("sharp");
  const resized = (width: number, height: number) =>
    sharp(bytes, { limitInputPixels: 40_000_000 }).rotate()
      .resize({ width, height, fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  let large: Buffer;
  let small: Buffer;
  try {
    [large, small] = await Promise.all([resized(1600, 2000), resized(600, 750)]);
  } catch {
    throw new ImageError("That photo could not be read. Try another one.");
  }
  const key = `${storeId}/${randomBytes(16).toString("hex")}.webp`;
  // Both writes must have finished before cleaning up, or one could land afterwards.
  const written = await Promise.allSettled([put(key, large), put(key.replace(/\.webp$/, "-s.webp"), small)]);
  const failed = written.find((result) => result.status === "rejected");
  if (failed) {
    await deleteImage(key);
    throw failed.reason;
  }
  return { key, bytes: large.length + small.length };
}

/** Best effort: a file left behind costs a little space, not a failed request. Says whether both files are gone. */
export async function deleteImage(key: string): Promise<boolean> {
  if (!KEY.test(key)) return false;
  const remote = r2();
  const gone = await Promise.all([key, key.replace(/\.webp$/, "-s.webp")].map(async (each) => {
    try {
      // Tried twice, so a moment's trouble does not leave a file taking up space.
      if (remote) await remote("DELETE", each).catch(() => remote("DELETE", each));
      else await rm(localPath(each), { force: true });
      return true;
    } catch (error) {
      console.error("Could not delete a photo", error);
      return false;
    }
  }));
  return gone.every(Boolean);
}

/** Serves a photo from the local folder. With R2 the browser goes to MEDIA_PUBLIC_URL instead. */
export async function localImageResponse(key: string): Promise<Response> {
  const body = KEY.test(key) ? await readFile(localPath(key)).catch(() => null) : null;
  if (!body) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(body), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
