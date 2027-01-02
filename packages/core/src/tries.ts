import { createHash } from "node:crypto";
import { getDb } from "@fashionos/db";

// For guesses that matter, such as passwords. rateLimiter counts inside one server; this counts for all of them.

const fingerprint = (key: string) => createHash("sha256").update(key).digest("hex");

/** Counts one try, and says whether it is still within the limit. */
export async function allowTry(key: string, limit: number, minutes: number): Promise<boolean> {
  // One statement, so tries made at the same moment are all counted.
  const [row] = await getDb().$queryRaw<{ count: number }[]>`
    INSERT INTO "Try" ("key", "count", "endsAt") VALUES (${fingerprint(key)}, 1, now() AT TIME ZONE 'UTC' + make_interval(mins => ${minutes}::int))
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "Try"."endsAt" <= now() AT TIME ZONE 'UTC' THEN 1 ELSE "Try"."count" + 1 END,
      "endsAt" = CASE WHEN "Try"."endsAt" <= now() AT TIME ZONE 'UTC' THEN excluded."endsAt" ELSE "Try"."endsAt" END
    RETURNING "count"`;
  return row!.count <= limit;
}

/** After getting it right, earlier mistakes no longer count. */
export async function forgetTries(key: string): Promise<void> {
  await getDb().try.deleteMany({ where: { key: fingerprint(key) } });
}

/** Called daily. */
export async function clearOldTries(): Promise<void> {
  await getDb().try.deleteMany({ where: { endsAt: { lt: new Date() } } });
}
