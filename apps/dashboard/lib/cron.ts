import { createHash, timingSafeEqual } from "node:crypto";

const digest = (text: string) => createHash("sha256").update(text).digest();

/** Whether a request comes from our own schedule, see vercel.json. */
export function isScheduled(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  return !!secret && timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`));
}
