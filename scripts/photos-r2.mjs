// Checks the Cloudflare R2 settings in .env with a real upload, then copies photos saved on this computer.
// Safe to run again: photos already there are skipped, and nothing on this computer is deleted.
import { randomBytes } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { AwsClient } from "aws4fetch";

const stop = (message) => { console.error(`\n✗ ${message}\n`); process.exit(1); };
const names = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET", "MEDIA_PUBLIC_URL"];
const missing = names.filter((name) => !process.env[name]?.trim());
if (missing.length) stop(`Fill in ${missing.join(", ")} in the .env file first. The app needs all five.`);
const [account, accessKeyId, secretAccessKey, bucket, publicUrl] = names.map((name) => process.env[name]);
if (!/^[a-f0-9]{32}$/.test(account)) stop("R2_ACCOUNT_ID should be 32 letters and digits. Copy it from the R2 page in Cloudflare.");
if (!URL.canParse(publicUrl) || !publicUrl.startsWith("https://")) stop("MEDIA_PUBLIC_URL should start with https://");
if (new URL(publicUrl).hostname.endsWith("r2.cloudflarestorage.com")) stop("MEDIA_PUBLIC_URL must be the bucket's public address (r2.dev or your own domain), not the S3 address.");

const client = new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto" });
const url = (key) => `https://${account}.r2.cloudflarestorage.com/${bucket}/${key}`;
const shown = (key) => `${publicUrl.replace(/\/+$/, "")}/${key}`;
const headers = { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable" };

async function ask(key, method, body) {
  const response = await client.fetch(url(key), { method, body, ...(body && { headers }) })
    .catch((error) => stop(`Could not reach Cloudflare: ${error.cause?.code ?? error.message}`));
  if (response.ok || (method === "HEAD" && response.status === 404)) return response;
  if (response.status === 404) stop(`There is no bucket called "${bucket}" in this account.`);
  if (response.status === 401 || response.status === 403) stop("Cloudflare refused the keys. Make a token with Object Read & Write for this bucket, and copy both keys again.");
  return stop(`Cloudflare answered ${response.status}.`);
}

// A real round trip: write, see it as a shopper's browser would, and remove it.
const test = `check/${randomBytes(16).toString("hex")}.webp`;
const sent = randomBytes(64);
await ask(test, "PUT", sent);
console.log("✓ Photos can be saved");
let seen = false;
let status = "no answer";
for (let tries = 0; tries < 4 && !seen; tries++) {
  if (tries) await wait(1500);
  // Whatever goes wrong here, the test photo still has to be removed below.
  try {
    const response = await fetch(shown(test), { signal: AbortSignal.timeout(15_000) });
    status = response.status;
    seen = response.ok && Buffer.from(await response.arrayBuffer()).equals(sent);
  } catch (error) {
    status = error.cause?.code ?? error.message;
  }
}
await ask(test, "DELETE");
console.log("✓ Photos can be deleted");
if (!seen) stop(`The photo was saved, but ${publicUrl} did not show it (${status}). Turn on public access for this bucket and check MEDIA_PUBLIC_URL.`);
console.log("✓ Shoppers can see them");

// Photos are uploaded in the dashboard, so a relative MEDIA_DIR counts from its folder (packages/core/src/media.ts).
const folder = resolve(import.meta.dirname, "../apps/dashboard", process.env.MEDIA_DIR ?? "../../.data/uploads");
const found = await readdir(folder, { recursive: true }).catch((error) => {
  // No folder yet only means no photos yet, unless somebody named the folder.
  if (error.code === "ENOENT" && !process.env.MEDIA_DIR) return [];
  return stop(`Could not read the photos in ${folder} (${error.code ?? error.message}). Nothing was copied.`);
});
const files = found
  .map((file) => file.replaceAll("\\", "/")).filter((file) => /^[\w-]{1,64}\/[a-f0-9]{32}(-s)?\.webp$/.test(file));
let copied = 0;
async function copyNext() {
  for (let key = files.pop(); key; key = files.pop()) {
    const body = await readFile(resolve(folder, key));
    const there = await ask(key, "HEAD");
    if (there.ok && Number(there.headers.get("content-length")) === body.length) continue;
    await ask(key, "PUT", body);
    copied++;
  }
}
const total = files.length;
await Promise.all(Array.from({ length: 6 }, copyNext));
console.log(`✓ ${total} photos on this computer: ${copied} copied now, ${total - copied} already there`);
console.log("\nReady. Restart the sites so they use Cloudflare.\n");
