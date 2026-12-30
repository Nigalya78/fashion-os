import { startTestDatabase } from "./packages/db/src/testing";

export default async function setup() {
  const db = await startTestDatabase();
  process.env.DATABASE_URL = db.appUrl;
  process.env.TEST_ADMIN_URL = db.adminUrl;
  return db.stop;
}
