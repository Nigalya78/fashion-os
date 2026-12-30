import { config } from "dotenv";
import { defineConfig } from "prisma/config";

config({ path: "../../.env", quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Migrations run as the owner role. Empty is fine for `prisma generate`.
  datasource: { url: process.env.DATABASE_ADMIN_URL ?? "" },
});
