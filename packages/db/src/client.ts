import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "./generated/prisma/client";

export type Tx = Prisma.TransactionClient;

const globalForDb = globalThis as unknown as { fashionosDb?: PrismaClient };

export function createClient(connectionString: string): PrismaClient {
  // Small pool: serverless runs many instances, and they share the database's connections.
  return new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 5, idleTimeoutMillis: 10_000 }) });
}

/** The application client. Connects as app_user, so row-level security applies. */
export function getDb(): PrismaClient {
  if (!globalForDb.fashionosDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    globalForDb.fashionosDb = createClient(url);
  }
  return globalForDb.fashionosDb;
}

export async function disconnectDb(): Promise<void> {
  await globalForDb.fashionosDb?.$disconnect();
  globalForDb.fashionosDb = undefined;
}
