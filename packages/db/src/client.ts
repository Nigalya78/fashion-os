import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "./generated/prisma/client";

export type Tx = Prisma.TransactionClient;

// The client is kept on globalThis so dev reloads do not open new pools. Its models and
// fields are kept with it: after `prisma generate` a running dev server must not reuse it.
const models = Object.entries(Prisma)
  .filter(([name]) => name.endsWith("ScalarFieldEnum"))
  .map(([name, fields]) => `${name}:${Object.keys(fields as object)}`)
  .join(";");
const globalForDb = globalThis as unknown as { fashionosDb?: { client: PrismaClient; models: string } };

export function createClient(connectionString: string): PrismaClient {
  // Small pool: serverless runs many instances, and they share the database's connections.
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString, max: 5, idleTimeoutMillis: 10_000 }),
    // A busy moment, such as the first visit to a cold server, should be slow rather than an error.
    transactionOptions: { maxWait: 10_000 },
  });
}

/** The application client. Connects as app_user, so row-level security applies. */
export function getDb(): PrismaClient {
  const kept = globalForDb.fashionosDb;
  if (kept?.models === models) return kept.client;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  // A server started before this change holds the bare client here, with no `.client`.
  void kept?.client?.$disconnect();
  globalForDb.fashionosDb = { client: createClient(url), models };
  return globalForDb.fashionosDb.client;
}

export async function disconnectDb(): Promise<void> {
  await globalForDb.fashionosDb?.client?.$disconnect();
  globalForDb.fashionosDb = undefined;
}
