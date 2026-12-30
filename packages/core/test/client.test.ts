import { disconnectDb, getDb } from "@fashionos/db";
import { afterAll, describe, expect, it } from "vitest";

afterAll(disconnectDb);

describe("database client", () => {
  it("is reused, until the models and fields it was built with change", () => {
    const first = getDb();
    expect(getDb()).toBe(first);

    // What a dev server holds after `prisma generate` has added a model or field.
    const kept = (globalThis as unknown as { fashionosDb: { models: string } }).fashionosDb;
    expect(kept.models).toContain("isActive");
    kept.models = "older";

    expect(getDb()).not.toBe(first);
  });

  it("replaces the bare client an already running server holds", async () => {
    const global = globalThis as unknown as { fashionosDb: unknown };
    const bare = getDb();
    global.fashionosDb = bare;

    const next = getDb();
    expect(next).not.toBe(bare);
    await expect(next.plan.count()).resolves.toBeGreaterThan(0);
    await bare.$disconnect();
  });
});
